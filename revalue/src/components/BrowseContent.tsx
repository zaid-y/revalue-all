"use client";

import { useSearchParams } from "next/navigation";
import Marketplace from "./Marketplace";

// /browse?cat=… | ?group=… | ?q=…, with the same list, filters and sort as the home page.
export default function BrowseContent() {
  const params = useSearchParams();
  return <Marketplace q={params.get("q") ?? ""} category={params.get("cat")} group={params.get("group")} sort={params.get("sort")} base="/browse" />;
}
