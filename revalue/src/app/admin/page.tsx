import { redirect } from "next/navigation";

// /admin on its own opens the first staff page.
export default function AdminIndex() {
  redirect("/admin/products");
}
