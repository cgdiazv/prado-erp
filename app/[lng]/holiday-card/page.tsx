import { Cinzel, Great_Vibes } from 'next/font/google';
import HolidayCardExperience from '@/components/holiday/HolidayCardExperience';

const greatVibes = Great_Vibes({
  weight: '400',
  subsets: ['latin'],
});

const cinzel = Cinzel({
  subsets: ['latin'],
});

export const metadata = {
  title: 'Happy Holidays from Prado',
  description:
    'A special animated Christmas & Holiday greeting card from the Prado Field Service Management team.',
};

type PageProps = {
  params: Promise<{
    lng: string;
  }>;
  searchParams: Promise<{
    name?: string;
  }>;
};

export default async function HolidayCardPage({ params, searchParams }: PageProps) {
  const [{ lng }, sp] = await Promise.all([params, searchParams]);
  const recipientName =
    typeof sp.name === 'string' ? sp.name.trim().slice(0, 60) : undefined;

  return (
    <HolidayCardExperience
      recipientName={recipientName}
      lng={lng}
      scriptFontClass={greatVibes.className}
      serifFontClass={cinzel.className}
    />
  );
}
