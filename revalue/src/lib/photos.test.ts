import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PHOTOS, extraPhotoName } from "./photos.ts";

test("extra photo names sit next to the main photo", () => {
  assert.equal(extraPhotoName("u1/abc.jpg", 2), "u1/abc-2.jpg");
  assert.equal(
    extraPhotoName("https://x.supabase.co/storage/v1/object/public/listing-photos/u1/abc.jpg", 3),
    "https://x.supabase.co/storage/v1/object/public/listing-photos/u1/abc-3.jpg",
  );
  assert.equal(extraPhotoName("u1/abc.jpg?v=1", 2), "u1/abc-2.jpg?v=1");
});

test("out-of-range numbers and non-jpg names give null", () => {
  assert.equal(extraPhotoName("u1/abc.jpg", 1), null);
  assert.equal(extraPhotoName("u1/abc.jpg", MAX_PHOTOS + 1), null);
  assert.equal(extraPhotoName("u1/abc.png", 2), null);
});
