import { MemberDirectory } from "@/components/admin/MemberDirectory";
import { PageHeader } from "@/components/admin/PageHeader";

export default function MembersPage() {
  return (
    <>
      <PageHeader title="Members" subtitle="Here is the whole community overview." />
      <MemberDirectory />
    </>
  );
}
