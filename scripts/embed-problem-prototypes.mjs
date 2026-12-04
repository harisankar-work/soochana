// Regenerates src/features/sentiment/problem-prototypes.json from the sentences in sentiment/protocol.ts.
// Run after changing those sentences, with the pinned MiniLM files in a local folder:
//   SOOCHANA_MODELS=/path/to/models node --experimental-strip-types scripts/embed-problem-prototypes.mjs
// where /path/to/models/Xenova/all-MiniLM-L6-v2/ holds config.json, tokenizer files and onnx/model_quantized.onnx.
// On 133 texts Node and browser margins differed by 0.0014 on average (at most 0.015), with no decision changed.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { env, pipeline } from "@huggingface/transformers";
import { MODEL_ID, MODEL_REVISION } from "../src/features/issues/protocol.ts";
import { OTHER_SENTENCES, PROBLEM_SENTENCES } from "../src/features/sentiment/protocol.ts";

const folder = process.env.SOOCHANA_MODELS;
assert.ok(folder, "Set SOOCHANA_MODELS to a folder that holds the pinned MiniLM files.");
const weights = await readFile(new URL(`${MODEL_ID}/onnx/model_quantized.onnx`, `file://${folder.replace(/\/?$/, "/")}`));
assert.equal(createHash("sha256").update(weights).digest("hex"), "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1", "Unexpected MiniLM weights.");
env.allowRemoteModels = false;
env.localModelPath = folder;
const extractor = await pipeline("feature-extraction", MODEL_ID, { dtype: "q8" });
async function encode(sentences) {
  const vectors = [];
  for (const sentence of sentences) {
    const output = await extractor(sentence, { pooling: "mean", normalize: true });
    vectors.push(Buffer.from(new Float32Array(output.data).buffer).toString("base64"));
  }
  return vectors;
}
const file = {
  modelId: MODEL_ID, modelRevision: MODEL_REVISION,
  problem: { sentences: PROBLEM_SENTENCES, vectors: await encode(PROBLEM_SENTENCES) },
  other: { sentences: OTHER_SENTENCES, vectors: await encode(OTHER_SENTENCES) },
};
await writeFile(new URL("../src/features/sentiment/problem-prototypes.json", import.meta.url), JSON.stringify(file, null, 1) + "\n");
console.log(`Wrote ${PROBLEM_SENTENCES.length + OTHER_SENTENCES.length} prototype vectors.`);
