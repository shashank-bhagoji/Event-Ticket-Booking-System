import test from "node:test";
import assert from "node:assert/strict";
import { resolveApiBaseUrl } from "../src/utils/apiUrl.js";

test("resolveApiBaseUrl normalizes Render and local URLs and ensures /api suffix", () => {
    assert.equal(resolveApiBaseUrl(undefined), "http://localhost:5000/api");
    assert.equal(resolveApiBaseUrl(""), "http://localhost:5000/api");
    assert.equal(resolveApiBaseUrl("https://eventpass-api.onrender.com"), "https://eventpass-api.onrender.com/api");
    assert.equal(resolveApiBaseUrl("https://eventpass-api.onrender.com/"), "https://eventpass-api.onrender.com/api");
    assert.equal(resolveApiBaseUrl("https://eventpass-api.onrender.com/api/"), "https://eventpass-api.onrender.com/api");
    assert.equal(resolveApiBaseUrl("http://localhost:5000/api"), "http://localhost:5000/api");
});
