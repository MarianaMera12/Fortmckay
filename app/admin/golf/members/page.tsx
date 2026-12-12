import { GolfMemberDirectory } from "@/components/admin/GolfMemberDirectory";
import { PageHeader } from "@/components/admin/PageHeader";

export default function GolfMembersPage() {
  return (
    <>
      <PageHeader
        title="Member"
        subtitle="Manage Golf members and view their simulator reservations."
        showGymOccupancy={false}
      />
      <GolfMemberDirectory />
    </>
  );
}
