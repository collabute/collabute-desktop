import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@renderer/components/ui/dialog";

type IntegrationManageDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  logo?: ReactNode;
  feedback?: ReactNode;
  children: ReactNode;
};

export function IntegrationManageDialog({
  open,
  onOpenChange,
  title,
  logo,
  feedback,
  children,
}: IntegrationManageDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-0 overflow-hidden p-0">
        <DialogHeader className="px-5 pb-2 pt-4">
          <div className="flex items-center gap-3 pe-8">
            {logo}
            <DialogTitle className="text-sm font-semibold tracking-tight">
              {title}
            </DialogTitle>
          </div>
        </DialogHeader>
        <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-5">
          {feedback}
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
