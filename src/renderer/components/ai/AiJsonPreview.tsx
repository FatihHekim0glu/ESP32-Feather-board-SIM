export function AiJsonPreview({ data }: { data: unknown }) {
  return (
    <pre className="p-3 text-xs font-mono bg-gray-800 rounded overflow-auto max-h-64">
      {JSON.stringify(data, null, 2)}
    </pre>
  );
}
