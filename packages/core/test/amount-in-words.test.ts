import { describe, expect, it } from "vitest";
import { amountInWordsInr } from "../src/amount-in-words.js";

describe("Indian amount in words", () => {
  it("formats rupees accurately using Lakh and Crore", () => {
    expect(amountInWordsInr(0)).toBe("Rupees Zero Only");
    expect(amountInWordsInr(11626)).toBe(
      "Rupees Eleven Thousand Six Hundred Twenty Six Only",
    );
    expect(amountInWordsInr(125450.5)).toBe(
      "Rupees One Lakh Twenty Five Thousand Four Hundred Fifty and Fifty Paise Only",
    );
    expect(amountInWordsInr(10000000)).toBe("Rupees One Crore Only");
  });
});
