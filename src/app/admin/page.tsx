import type { Metadata } from "next";
import AdminConsole from "@/components/admin/AdminConsole";
import { AdminGate } from "@/components/admin/AdminGate";

export const metadata: Metadata = {
  title: "Admin Mapping Console",
  description:
    "Map buildings, destinations, classrooms, walkway nodes and edges for CAMPUSLY with validation, backups and GeoJSON import/export.",
};

export default function AdminPage() {
  return <AdminGate><AdminConsole /></AdminGate>;
}
