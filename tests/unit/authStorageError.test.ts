import { describe, expect, it } from "vitest";
import { LOGIN_STORAGE_ERROR_MESSAGE, isStorageError } from "../../lib/authStorageError";

describe("isStorageError", () => {
  it("저장소 예외 이름만 true", () => {
    for (const name of ["SecurityError", "QuotaExceededError", "NS_ERROR_DOM_QUOTA_REACHED"]) expect(isStorageError(Object.assign(new Error("x"), { name }))).toBe(true);
    expect(isStorageError(new TypeError("Failed to fetch"))).toBe(false);
    expect(isStorageError(null)).toBe(false);
    expect(isStorageError("SecurityError")).toBe(false);
  });
  it("안내 문구", () => {
    expect(LOGIN_STORAGE_ERROR_MESSAGE).toBe("로그인 정보를 저장하지 못했어요. 브라우저의 저장소 설정을 확인한 후 다시 시도해 주세요.");
  });
});
