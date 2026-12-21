// 9 个通用原生内置能力清单（按启动顺序），由 src/host/builtin-features.js 静态装配。

import stickers from './stickers/index.js'
import voice from './voice/index.js'
import imagegen from './imagegen/index.js'
import song from './song/index.js'
import videoUnderstand from './video-understand/index.js'
import video from './video/index.js'
import bili from './bili/index.js'
import imageRecovery from './image-recovery/index.js'
import inputRejectionNotice from './input-rejection-notice/index.js'

export const BUILTINS = [stickers, voice, imagegen, song, videoUnderstand, video, bili, imageRecovery, inputRejectionNotice]
