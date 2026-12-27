import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Check, Copy, X } from 'lucide-react';
import { contrast } from '@/lib/shade';
import { copyText } from '@/lib/copyText';

interface ColorSwatchProps {
  color: string;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  layout?: 'row' | 'cell' | 'palette';
  showControls?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onCopyBlocked?: (text: string) => void;
  editMode?: boolean;
  compact?: boolean;
  className?: string;
}

export const ColorSwatch = ({ 
  color, 
  label, 
  size = 'md', 
  layout = 'row',
  showControls = false, 
  onEdit, 
  onDelete,
  onCopyBlocked,
  editMode = false,
  compact = false,
  className 
}: ColorSwatchProps) => {
  const [copied, setCopied] = useState<'hash' | 'hex' | null>(null);
  const resetCopy = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(resetCopy.current), []);
  const { toast } = useToast();

  const sizes = {
    sm: 'w-10 h-10',
    md: 'w-14 h-14', 
    lg: 'w-20 h-20'
  };

  const copyColor = (colorCode: string, includeHash: boolean = true) => {
    const textToCopy = includeHash ? colorCode : colorCode.replace('#', '');
    copyText(textToCopy).then(ok => {
      if (!ok) {
        if (onCopyBlocked) onCopyBlocked(textToCopy);
        else toast({ description: 'Your browser blocked copying. Select the HEX code to copy it.', variant: 'destructive' });
        return;
      }
      setCopied(includeHash ? 'hash' : 'hex');
      if (layout !== 'palette') toast({ description: `Copied ${textToCopy}`, duration: 2000 });
      clearTimeout(resetCopy.current);
      resetCopy.current = setTimeout(() => setCopied(null), 1600);
    });
  };

  // Helper to detect light colors
  const isLightColor = (hex: string) => {
    const c = hex.replace('#', '');
    const r = parseInt(c.substring(0, 2), 16);
    const g = parseInt(c.substring(2, 4), 16);
    const b = parseInt(c.substring(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 200;
  };

  if (layout === 'cell') {
    const light = isLightColor(color);
    const SWATCH = compact ? 'clamp(46px, 3.4vw, 62px)' : 'clamp(92px, 6.8vw, 112px)';
    const CONTROL_ROW = SWATCH;
    return (
      <div
        className={cn(
          compact
            ? "flex flex-col items-center gap-1 p-1.5 rounded-lg border relative"
            : "flex flex-col items-center gap-1.5 p-2.5 rounded-lg border relative",
          "border-border/70",
          className
        )}
        style={{
          background: 'linear-gradient(to bottom, #f0f0f3, #e2e2e8)',
          boxShadow: '0 4px 6px rgba(0,0,0,0.15), 0 10px 20px rgba(0,0,0,0.18), 0 16px 36px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -2px 4px rgba(0,0,0,0.06)',
          border: '1px solid rgba(0,0,0,0.12)',
        }}
      >
        {/* Color swatch */}
        <div 
          className={cn(
            "rounded-md cursor-pointer transition-all hover:scale-[1.04] hover:-translate-y-0.5",
            editMode && "hover:ring-2 hover:ring-gym-primary"
          )}
          style={{ 
            width: SWATCH, height: SWATCH,
            backgroundColor: color,
            boxShadow: light
              ? '0 4px 12px rgba(0,0,0,0.25), 0 8px 24px rgba(0,0,0,0.15), 0 1px 3px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -2px 0 rgba(0,0,0,0.08)'
              : `0 4px 12px ${color}66, 0 8px 24px rgba(0,0,0,0.2), 0 1px 3px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -2px 0 rgba(0,0,0,0.15)`,
            border: light ? '2.5px solid rgba(0,0,0,0.3)' : '2px solid rgba(255,255,255,0.35)'
          }}
          onClick={editMode ? onEdit : () => copyColor(color)}
          title={editMode ? "Click to edit color" : "Click to copy color"}
        />
        
        {/* Hex code */}
        <div
          className={cn(
            "font-mono font-bold text-foreground select-all leading-none",
            "text-[15px]"
          )}
        >
          {color}
        </div>
        
        {/* Label */}
        {label && !compact && (
          <div className="text-[10px] text-muted-foreground font-medium leading-none text-center">
            {label}
          </div>
        )}

        {/* Copy buttons */}
        {showControls && !compact && (
          <div className="grid grid-cols-2 gap-1 mx-auto" style={{ width: CONTROL_ROW }}>
            <button
              onClick={() => copyColor(color, true)}
              className={cn(
                "h-7 px-0 text-[11px] font-bold rounded transition-all duration-150 active:translate-y-[1px] leading-none cursor-pointer",
                copied === 'hash' ? "text-white" : "text-foreground"
              )}
              style={{
                background: copied === 'hash' 
                  ? color
                  : 'linear-gradient(to bottom, #e8e8ec, #c8c8cf)',
                color: copied === 'hash' ? (contrast(color, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#111111') : undefined,
                border: '1px solid rgba(0,0,0,0.22)',
                boxShadow: '0 3px 6px rgba(0,0,0,0.2), 0 1px 2px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.8), inset 0 -1px 0 rgba(0,0,0,0.12)',
              }}
              title="Copy with #"
            >
              #
            </button>
            <button
              onClick={() => copyColor(color, false)}
              className={cn(
                "h-7 px-0 text-[11px] font-bold rounded transition-all duration-150 active:translate-y-[1px] leading-none cursor-pointer",
                copied === 'hex' ? "text-white" : "text-foreground"
              )}
              style={{
                background: copied === 'hex' 
                  ? color
                  : 'linear-gradient(to bottom, #e8e8ec, #c8c8cf)',
                color: copied === 'hex' ? (contrast(color, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#111111') : undefined,
                border: '1px solid rgba(0,0,0,0.22)',
                boxShadow: '0 3px 6px rgba(0,0,0,0.2), 0 1px 2px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.8), inset 0 -1px 0 rgba(0,0,0,0.12)',
              }}
              title="Copy without #"
            >
              HEX
            </button>
          </div>
        )}

        {/* Delete button in edit mode */}
        {editMode && onDelete && (
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="absolute -top-1.5 -right-1.5 p-0 h-5 w-5 text-destructive hover:bg-destructive/10 border-destructive/30 rounded-full"
            title="Remove color"
          >
            <X className="w-3 h-3" />
          </Button>
        )}
      </div>
    );
  }

  if (layout === 'palette') {
    const Icon = copied ? Check : Copy;
    return (
      <button type="button" className={className} data-color-swatch data-copied={copied || undefined}
        aria-label={`Copy ${label || 'color'} ${color}`} onClick={() => copyColor(color)}>
        <span data-color-label style={{ backgroundColor: color, color: contrast(color, '#FFFFFF') >= 4.5 ? '#fff' : '#000' }}>
          <code aria-hidden="true">{color}</code>
        </span>
        {showControls && (
          <span data-color-copy aria-live="polite">
            <Icon aria-hidden="true" />{copied ? 'Copied' : 'Copy'}
          </span>
        )}
      </button>
    );
  }

  return (
    <div data-color-swatch className={cn("flex items-center gap-2 relative", className)}>
      <div
        className={cn(
          "rounded-xl flex-shrink-0 cursor-pointer transition-smooth hover:scale-105",
          sizes[size],
          editMode && "cursor-pointer hover:ring-2 hover:ring-gym-primary"
        )}
        style={{ 
          backgroundColor: color,
          boxShadow: `0 3px 8px ${color}55, 0 1px 3px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -1px 0 rgba(0,0,0,0.15)`,
          border: color.toLowerCase() === '#ffffff' || color.toLowerCase() === '#fff' || color.toLowerCase() === '#fefefe'
            ? '2px solid rgba(0,0,0,0.15)'
            : '2px solid rgba(255,255,255,0.4)'
        }}
        onClick={editMode ? onEdit : () => copyColor(color)}
        title={editMode ? "Click to edit color" : "Click to copy color"}
      />
      
      {(label || showControls) && (
        <div data-color-label className="flex-1 min-w-0">
          <div className="font-mono text-sm font-bold text-foreground select-all">
            {color}
          </div>
          {label && !compact && (
            <div className="text-xs text-muted-foreground font-medium">
              {label}
            </div>
          )}
        </div>
      )}

      {showControls && (
        <div data-color-controls className="flex gap-1.5">
          <button
            type="button" aria-label={`Copy ${color} with #`}
            data-copied={copied === 'hash' || undefined}
            onClick={() => copyColor(color, true)}
            className={cn(
              "px-3 py-1.5 h-9 text-xs font-bold rounded-lg transition-all duration-150 active:translate-y-[1px]",
              copied === 'hash' 
                ? "text-white" 
                : "text-foreground"
            )}
            style={{
              background: copied === 'hash'
                ? color
                : 'linear-gradient(to bottom, #ffffff, #e0e0e0)',
              color: copied === 'hash' ? (contrast(color, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#111111') : undefined,
              border: copied === 'hash' ? 'none' : '1.5px solid rgba(0,0,0,0.2)',
              boxShadow: copied === 'hash'
                ? `0 3px 6px ${color}55, inset 0 1px 0 rgba(255,255,255,0.3)`
                : '0 3px 6px rgba(0,0,0,0.15), 0 1px 2px rgba(0,0,0,0.1), inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(0,0,0,0.08)',
            }}
            title={`Copy with # (${color})`}
          >
            #
          </button>
          <button
            type="button" aria-label={`Copy ${color} without #`} data-copy-format="hex"
            data-copied={copied === 'hex' || undefined}
            onClick={() => copyColor(color, false)}
            className={cn(
              "px-3 py-1.5 h-9 text-xs font-bold rounded-lg transition-all duration-150 active:translate-y-[1px]",
              copied === 'hex' 
                ? "text-white" 
                : "text-foreground"
            )}
            style={{
              background: copied === 'hex'
                ? color
                : 'linear-gradient(to bottom, #ffffff, #e0e0e0)',
              color: copied === 'hex' ? (contrast(color, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#111111') : undefined,
              border: copied === 'hex' ? 'none' : '1.5px solid rgba(0,0,0,0.2)',
              boxShadow: copied === 'hex'
                ? `0 3px 6px ${color}55, inset 0 1px 0 rgba(255,255,255,0.3)`
                : '0 3px 6px rgba(0,0,0,0.15), 0 1px 2px rgba(0,0,0,0.1), inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(0,0,0,0.08)',
            }}
            title={`Copy without # (${color.replace(/^#/, '')})`}
          >
            HEX
          </button>
        </div>
      )}

      {editMode && onDelete && (
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className="px-1.5 py-1 h-7 text-xs text-destructive hover:bg-destructive/10 border-destructive/30 flex-shrink-0"
          title="Remove color"
        >
          <X className="w-3 h-3" />
        </Button>
      )}
    </div>
  );
};
