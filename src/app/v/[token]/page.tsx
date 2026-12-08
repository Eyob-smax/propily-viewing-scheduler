import { MagicLinkPortal } from '@/components/MagicLinkPortal';

export default async function ApplicantMagicLinkPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <MagicLinkPortal token={token} />;
}
