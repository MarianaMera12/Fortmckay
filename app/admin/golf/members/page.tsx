import { MemberDirectory } from "@/components/admin/MemberDirectory";
import { PageHeader } from "@/components/admin/PageHeader";

export default function GolfMembersPage() {
  return (
    <>
      <PageHeader
        title="Member"
        subtitle="Manage the shared community member directory."
        showGymOccupancy={false}
      />
      <MemberDirectory />
    </>
  );
}
