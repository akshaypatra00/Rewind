interface PlaceholderPageProps {
  title: string;
  description: string;
}

export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <div className="flex h-full flex-col justify-center p-8">
      <div className="max-w-lg rounded-xl border border-zinc-800/80 bg-surface-900 p-6">
        <h2 className="text-lg font-semibold text-zinc-100">{title}</h2>
        <p className="mt-2 text-sm text-zinc-400">{description}</p>
      </div>
    </div>
  );
}
