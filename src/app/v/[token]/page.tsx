import type { Metadata } from 'next';
import { MagicLinkPortal } from '@/components/MagicLinkPortal';

export const metadata: Metadata = {
  title: 'Applicant Viewing Pass',
};

export default async function ApplicantMagicLinkPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <MagicLinkPortal token={token} />;
}
