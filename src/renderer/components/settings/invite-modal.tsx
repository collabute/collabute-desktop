import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Airplane01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { useState, useCallback, useEffect, useRef } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useSendInvitation } from "../../hooks/use-team-queries";

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function InviteModal({ isOpen, onClose }: InviteModalProps) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const sendInvitation = useSendInvitation();

  useEffect(() => {
    if (isOpen) {
      setEmail("");
      setError(null);
      setSuccess(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail) {
        setError("Email is required");
        return;
      }

      setError(null);
      setSuccess(false);

      sendInvitation.mutate(trimmedEmail, {
        onSuccess: (result) => {
          if (result.success) {
            setSuccess(true);
            setEmail("");
            setTimeout(() => onClose(), 1500);
          } else {
            setError(result.error ?? "Failed to send invitation");
          }
        },
        onError: (err) => {
          setError(
            err instanceof Error ? err.message : "Failed to send invitation"
          );
        },
      });
    },
    [email, sendInvitation, onClose]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-sm mx-4 bg-background border border-border rounded-lg shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">
            Invite Teammate
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-muted-foreground hover:text-foreground transition-colors rounded"
          >
            <HugeiconsIcon icon={Cancel01Icon} weight="regular" className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="invite-email"
              className="text-xs font-medium text-muted-foreground"
            >
              Email address
            </label>
            <Input
              ref={inputRef}
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              disabled={sendInvitation.isPending}
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
          {success && (
            <p className="text-xs text-green-500">Invitation sent!</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={sendInvitation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={sendInvitation.isPending || !email.trim()}
            >
              {sendInvitation.isPending ? (
                "Sending..."
              ) : (
                <>
                  <HugeiconsIcon icon={Airplane01Icon} weight="regular" className="w-3.5 h-3.5 mr-1.5" />
                  Send Invite
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
