import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 space-y-6">
      <div className="font-pixel text-7xl text-canopy animate-pulse">404</div>
      <h1 className="font-pixel text-3xl text-bone">Lost in the Jungle</h1>
      <p className="text-sm text-fog max-w-md leading-relaxed">
        The page you are looking for doesn&apos;t exist, has been moved, or was already chopped down by a player with high Sweep.
      </p>
      <div className="pt-4">
        <Link
          href="/"
          className="inline-block bg-canopy hover:bg-canopy/80 text-bark font-pixel font-bold text-sm px-6 py-3 rounded-lg border border-thicket transition-colors"
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
