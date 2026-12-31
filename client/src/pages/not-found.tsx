import { AlertCircle } from "lucide-react";
import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 text-cs-text">
      <div className="w-full max-w-md border border-cs-border bg-cs-window p-6 space-y-4">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-8 w-8 text-red-500" />
          <h1 className="text-2xl font-bold">404 Page Not Found</h1>
        </div>
        <p className="text-sm">There is nothing here.</p>
        <Link href="/" className="cs-button inline-block">
          Back to the desktop
        </Link>
      </div>
    </div>
  );
}
