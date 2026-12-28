import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import manifest from "@/app/manifest";

// PNG stores width and height at bytes 16-23.
const size = (file: string) => {
  const b = readFileSync(file);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

test("the app is installable: standalone manifest with real icons of the stated size", () => {
  const m = manifest();
  expect(m).toMatchObject({ name: "DayFlow", start_url: "/", display: "standalone" });
  for (const icon of m.icons ?? []) expect(size(`public${icon.src}`)).toBe(icon.sizes);
  expect(m.icons?.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
});

test("browser tab and iPhone icons exist", () => {
  expect(existsSync("src/app/icon.svg")).toBe(true);
  expect(size("src/app/apple-icon.png")).toBe("180x180");
});
