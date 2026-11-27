import { notFound } from "next/navigation";
import { salaValida } from "@/lib/sala";
import { Sala } from "@/components/sala/Sala";

export default async function PaginaSala({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!salaValida(id)) notFound();
  return <Sala id={id} />;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `${id} · Telinha` };
}
