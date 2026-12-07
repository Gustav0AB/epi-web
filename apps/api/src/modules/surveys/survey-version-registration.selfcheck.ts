import assert from "node:assert/strict";
import type { Request, Response, NextFunction } from "express";
import { surveysController } from "./surveys.controller.js";
import { surveysService } from "./surveys.service.js";

const original = surveysService.registerDefinition;
let receivedBase: string | undefined;
surveysService.registerDefinition = async (input) => {
  receivedBase = input.baseDefinitionId;
  return { definitionId: "new-version", reprocessed: 0, stillPending: 0, errors: 0 };
};
try {
  let status = 0;
  let result: any;
  let error: unknown;
  const response = {
    status(value: number) { status = value; return this; },
    json(value: unknown) { result = value; return this; },
  } as Response;
  const base = "a1111111-1111-4111-8111-111111111111";
  await surveysController.registerDefinition({
    body: { jotformFormId: "form", siteId: "site", type: "LOCAL", baseDefinitionId: base },
    user: { sub: "admin" },
  } as unknown as Request, response, ((value: unknown) => { error = value; }) as NextFunction);
  assert.equal(error, undefined);
  assert.equal(status, 201);
  assert.equal(receivedBase, base);
  assert.equal(result.data.versionReprocess, null);
  assert.equal(result.data.versionReprocessFailed, false);
} finally {
  surveysService.registerDefinition = original;
}
