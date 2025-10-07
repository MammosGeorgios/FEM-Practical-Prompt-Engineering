// Metadata tracking system for prompt journal
// Public API:
//  trackModel(modelName: string, content: string): MetadataObject
//  updateTimestamps(metadata: MetadataObject): MetadataObject
//  estimateTokens(text: string, isCode: boolean): TokenEstimate
//
// Schema:
//  MetadataObject = { model, createdAt, updatedAt, tokenEstimate }
//  TokenEstimate = { min, max, confidence }
//
// Validation Rules:
//  - model: non-empty string <= 100 chars
//  - all dates valid ISO 8601 strings
//  - updatedAt >= createdAt
//  - throws descriptive Errors
(function(global){
  'use strict';

  /** @typedef {{ min:number, max:number, confidence:'high'|'medium'|'low' }} TokenEstimate */
  /** @typedef {{ model:string, createdAt:string, updatedAt:string, tokenEstimate:TokenEstimate }} MetadataObject */

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function isValidISO8601(str) {
    if (typeof str !== 'string') return false;
    // Basic ISO check via Date parse & pattern
    const isoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
    if (!isoPattern.test(str)) return false;
    const time = Date.parse(str);
    return !Number.isNaN(time);
  }

  /** Estimate tokens for natural language or code */
  function estimateTokens(text, isCode) {
    assert(typeof text === 'string', 'estimateTokens: text must be a string');
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/g) : [];
    const wordCount = words.length;
    const charCount = trimmed.length;
    const baseMin = Math.round(0.75 * wordCount);
    const baseMax = Math.round(0.25 * charCount);
    const multiplier = isCode ? 1.3 : 1;
    const min = Math.max(0, Math.round(baseMin * multiplier));
    const max = Math.max(min, Math.round(baseMax * multiplier));
    let confidence;
    const upper = max;
    if (upper < 1000) confidence = 'high';
    else if (upper <= 5000) confidence = 'medium';
    else confidence = 'low';
    return { min, max, confidence };
  }

  /** Create metadata for a model & content */
  function trackModel(modelName, content) {
    assert(typeof modelName === 'string' && modelName.trim().length > 0, 'trackModel: modelName must be a non-empty string');
    const name = modelName.trim();
    assert(name.length <= 100, 'trackModel: modelName exceeds 100 character limit');
    assert(typeof content === 'string' && content.trim().length > 0, 'trackModel: content must be a non-empty string');
    const createdAt = new Date().toISOString();
    const updatedAt = createdAt; // initial same
    const tokenEstimate = estimateTokens(content, looksLikeCode(content));
    const meta = { model: name, createdAt, updatedAt, tokenEstimate };
    validateMetadata(meta);
    return meta;
  }

  function looksLikeCode(text) {
    // Heuristic: contains braces/semicolons and line breaks or typical keywords
    return /[{};<>]/.test(text) || /(function|const |let |class |=>)/.test(text);
  }

  /** Update only timestamps */
  function updateTimestamps(metadata) {
    assert(metadata && typeof metadata === 'object', 'updateTimestamps: metadata must be object');
    const copy = JSON.parse(JSON.stringify(metadata));
    assert(isValidISO8601(copy.createdAt), 'updateTimestamps: createdAt invalid ISO 8601');
    copy.updatedAt = new Date().toISOString();
    assert(isValidISO8601(copy.updatedAt), 'updateTimestamps: failed to generate ISO timestamp');
    assert(Date.parse(copy.updatedAt) >= Date.parse(copy.createdAt), 'updateTimestamps: updatedAt earlier than createdAt');
    validateMetadata(copy);
    return copy;
  }

  function validateMetadata(meta) {
    assert(meta && typeof meta === 'object', 'validateMetadata: metadata must be object');
    assert(typeof meta.model === 'string' && meta.model.trim().length > 0, 'validateMetadata: model must be non-empty string');
    assert(meta.model.trim().length <= 100, 'validateMetadata: model length > 100');
    assert(isValidISO8601(meta.createdAt), 'validateMetadata: createdAt invalid');
    assert(isValidISO8601(meta.updatedAt), 'validateMetadata: updatedAt invalid');
    assert(Date.parse(meta.updatedAt) >= Date.parse(meta.createdAt), 'validateMetadata: updatedAt earlier than createdAt');
    const te = meta.tokenEstimate;
    assert(te && typeof te === 'object', 'validateMetadata: tokenEstimate missing');
    ['min','max'].forEach(k => assert(Number.isFinite(te[k]) && te[k] >= 0, `validateMetadata: tokenEstimate.${k} invalid`));
    assert(['high','medium','low'].includes(te.confidence), 'validateMetadata: tokenEstimate.confidence invalid');
  }

  const api = { trackModel, updateTimestamps, estimateTokens };
  // UMD style attach
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.MetadataTracker = api;
})(typeof window !== 'undefined' ? window : globalThis);
