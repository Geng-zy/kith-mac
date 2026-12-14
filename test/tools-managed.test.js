import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { findFfmpeg } from '../src/core/img.js'
import { installManagedFfmpeg, probeFfmpegStatus, resolveFinalDownloadUrl } from '../src/core/tools-managed.js'

test('probeFfmpegStatus 按 config → 托管目录 → PATH → Homebrew → /usr/local 优先级探测', () => {
  const configured = '/custom/ffmpeg'
  const managed = '/tmp/Kith/bin/ffmpeg'
  const inPath = '/opt/bin/ffmpeg'
  const hb = '/opt/homebrew/bin/ffmpeg'
  const existing = new Set([configured, managed, inPath, hb])
  const exists = (p) => existing.has(p)

  assert.equal(probeFfmpegStatus({ configuredPath: configured, managedPath: managed, pathEnv: '/opt/bin', exists }).source, 'config')

  existing.delete(configured)
  const r2 = probeFfmpegStatus({ configuredPath: '', managedPath: managed, pathEnv: '/opt/bin', exists })
  assert.equal(r2.source, 'managed')
  assert.equal(r2.path, managed)
  assert.equal(findFfmpeg('', { managedPath: managed, pathEnv: '/opt/bin', exists }), managed)

  existing.delete(managed)
  assert.equal(probeFfmpegStatus({ configuredPath: '', managedPath: managed, pathEnv: '/opt/bin', exists }).source, 'path')

  existing.delete(inPath)
  assert.equal(probeFfmpegStatus({ configuredPath: '', managedPath: managed, pathEnv: '/usr/bin', exists }).source, 'homebrew')
})

test('installManagedFfmpeg：仅支持 Apple Silicon macOS、校验 sha256 与公网重定向、原子写入且设 0o755', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-ffmpeg-'))
  try {
    // 非 Apple Silicon macOS 明确拒绝（且绝不含 Windows 下载分支）
    const nonArm = await installManagedFfmpeg({
      targetDir: dir,
      platform: 'win32',
      arch: 'x64',
    })
    assert.equal(nonArm.ok, false)
    assert.match(nonArm.message, /Apple Silicon|macOS/)

    const fakeBin = Buffer.from('#!/bin/sh\necho ffmpeg version 7.1\n')
    const validSha = createHash('sha256').update(fakeBin).digest('hex')

    // SHA256 不匹配必须拦截，不落盘残余文件
    const badHash = await installManagedFfmpeg({
      targetDir: dir,
      platform: 'darwin',
      arch: 'arm64',
      downloadUrl: 'https://downloads.example.com/ffmpeg-arm64',
      expectedSha256: '0'.repeat(64),
      fetchGuardedImpl: async () => new Response(fakeBin, { status: 200 }),
    })
    assert.equal(badHash.ok, false)
    assert.match(badHash.message, /校验|sha256/i)

    // 正常校验与原子替换
    const ok = await installManagedFfmpeg({
      targetDir: dir,
      platform: 'darwin',
      arch: 'arm64',
      downloadUrl: 'https://downloads.example.com/ffmpeg-arm64',
      expectedSha256: validSha,
      fetchGuardedImpl: async () => new Response(fakeBin, { status: 200 }),
      verifyBinary: () => ({ ok: true, version: '7.1' }),
    })
    assert.equal(ok.ok, true)
    const dest = join(dir, 'ffmpeg')
    assert.equal(ok.path, dest)
    assert.equal(readFileSync(dest, 'utf8'), fakeBin.toString('utf8'))
    assert.equal(statSync(dest).mode & 0o777, 0o755)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/** @param {import('node:http').RequestListener} handler */
async function withMockServer(handler, fn) {
  const server = createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const addr = server.address()
  const base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`
  try {
    await fn(base)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('installManagedFfmpeg：跟随 302 重定向后再请求 ${resolvedUrl}.sha256，避开 /redirect/*.sha256 404', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-ffmpeg-redir-'))
  const fakeBin = Buffer.from('#!/bin/sh\necho ffmpeg version 7.1-redir\n')
  const sha = createHash('sha256').update(fakeBin).digest('hex')
  /** @type {string[]} */
  const hits = []

  try {
    await withMockServer((req, res) => {
      hits.push(`${req.method} ${req.url}`)
      if (req.url === '/redirect/latest/macos/arm64/release/ffmpeg.zip') {
        res.writeHead(302, { Location: '/download/build123/ffmpeg.zip' })
        res.end()
        return
      }
      if (req.url === '/redirect/latest/macos/arm64/release/ffmpeg.zip.sha256') {
        res.writeHead(404)
        res.end('not found')
        return
      }
      if (req.url === '/download/build123/ffmpeg.zip.sha256') {
        res.writeHead(200, { 'Content-Type': 'text/plain' })
        res.end(`${sha}  ffmpeg.zip\n`)
        return
      }
      if (req.url === '/download/build123/ffmpeg.zip') {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' })
        res.end(req.method === 'HEAD' ? undefined : fakeBin)
        return
      }
      res.writeHead(404)
      res.end()
    }, async (base) => {
      // 1) 未显式传 checksumUrl：先解析 302 → 直接请求 /download/build123/ffmpeg.zip.sha256 和 /download/build123/ffmpeg.zip
      const r1 = await installManagedFfmpeg({
        targetDir: dir,
        platform: 'darwin',
        arch: 'arm64',
        downloadUrl: `${base}/redirect/latest/macos/arm64/release/ffmpeg.zip`,
        allowLoopbackHttp: true,
        verifyBinary: () => ({ ok: true, version: 'ffmpeg version 7.1-redir' }),
      })
      assert.equal(r1.ok, true, r1.message)
      assert.equal(r1.sha256, sha)
      assert.equal(readFileSync(join(dir, 'ffmpeg'), 'utf8'), fakeBin.toString('utf8'))
      assert.equal(statSync(join(dir, 'ffmpeg')).mode & 0o777, 0o755)
      assert.ok(hits.includes('GET /download/build123/ffmpeg.zip.sha256'), '应请求最终构建地址的 .sha256')
      assert.ok(hits.includes('GET /download/build123/ffmpeg.zip'), '应直接从最终构建地址下载 zip')
      assert.ok(!hits.includes('GET /redirect/latest/macos/arm64/release/ffmpeg.zip.sha256'), '不应请求 404 的 /redirect/...sha256')

      // 2) 显式传入 /redirect/...sha256 遇 404 时自动回退到 ${resolvedUrl}.sha256
      hits.length = 0
      const r2 = await installManagedFfmpeg({
        targetDir: dir,
        platform: 'darwin',
        arch: 'arm64',
        downloadUrl: `${base}/redirect/latest/macos/arm64/release/ffmpeg.zip`,
        checksumUrl: `${base}/redirect/latest/macos/arm64/release/ffmpeg.zip.sha256`,
        allowLoopbackHttp: true,
        verifyBinary: () => ({ ok: true, version: 'ffmpeg version 7.1-redir' }),
      })
      assert.equal(r2.ok, true, r2.message)
      assert.ok(hits.includes('GET /redirect/latest/macos/arm64/release/ffmpeg.zip.sha256'), '显式传入时先尝试自定义 checksumUrl')
      assert.ok(hits.includes('GET /download/build123/ffmpeg.zip.sha256'), '404 后应回退到最终地址 .sha256')
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('resolveFinalDownloadUrl：HEAD 返回 404 时降级 GET 跟随 307，且默认拒绝非 HTTPS/回环/过长重定向', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-ffmpeg-307-'))
  const fakeBin = Buffer.from('#!/bin/sh\necho ffmpeg version 7.1-307\n')
  const sha = createHash('sha256').update(fakeBin).digest('hex')

  try {
    await withMockServer((req, res) => {
      if (req.url === '/redirect/latest/macos/arm64/snapshot/ffmpeg.zip') {
        if (req.method === 'HEAD') {
          res.writeHead(404)
          res.end('404 page not found')
          return
        }
        res.writeHead(307, { Location: '/download/build456/ffmpeg.zip' })
        res.end('<a href="/download/build456/ffmpeg.zip">Temporary Redirect</a>')
        return
      }
      if (req.url === '/download/build456/ffmpeg.zip.sha256') {
        res.writeHead(200)
        res.end(`${sha}  ffmpeg.zip\n`)
        return
      }
      if (req.url === '/download/build456/ffmpeg.zip') {
        res.writeHead(200)
        res.end(req.method === 'HEAD' ? undefined : fakeBin)
        return
      }
      if (req.url?.startsWith('/loop/')) {
        const n = Number(req.url.slice(6)) || 0
        res.writeHead(302, { Location: `/loop/${n + 1}` })
        res.end()
        return
      }
      res.writeHead(404)
      res.end()
    }, async (base) => {
      const resolved = await resolveFinalDownloadUrl(`${base}/redirect/latest/macos/arm64/snapshot/ffmpeg.zip`, {
        allowLoopbackHttp: true,
      })
      assert.equal(resolved, `${base}/download/build456/ffmpeg.zip`)

      const r = await installManagedFfmpeg({
        targetDir: dir,
        platform: 'darwin',
        arch: 'arm64',
        downloadUrl: `${base}/redirect/latest/macos/arm64/snapshot/ffmpeg.zip`,
        allowLoopbackHttp: true,
        verifyBinary: () => ({ ok: true, version: 'ffmpeg version 7.1-307' }),
      })
      assert.equal(r.ok, true, r.message)

      // 默认（生产）严格拒绝回环与明文 HTTP
      await assert.rejects(
        () => resolveFinalDownloadUrl(`${base}/redirect/latest/macos/arm64/snapshot/ffmpeg.zip`),
        /只允许 https/,
      )
      // 超过 5 跳必须拒绝
      await assert.rejects(
        () => resolveFinalDownloadUrl(`${base}/loop/0`, { allowLoopbackHttp: true }),
        /重定向次数太多/,
      )
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
