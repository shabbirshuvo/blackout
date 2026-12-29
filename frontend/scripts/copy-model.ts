// Puts the model where the website can load it. Runs before dev and build. Made by lab.export_model.
import { copyFileSync, mkdirSync } from 'node:fs'
import { MODEL_VERSION } from '../src/engine/version.ts'
import { root } from './files.ts'

const from = new URL('lab/model/', root), to = new URL(`frontend/public/models/${MODEL_VERSION}/`, root)
mkdirSync(to, { recursive: true })
for (const file of ['model.onnx', 'tokenizer.json', 'config.json']) copyFileSync(new URL(file, from), new URL(file, to))
copyFileSync(new URL('lab/ocr/deu.traineddata', root), new URL('deu.traineddata', to))
