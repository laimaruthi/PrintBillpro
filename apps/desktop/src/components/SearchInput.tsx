import { useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxWidth?: number;
  compact?: boolean;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  maxWidth = 300,
  compact = true,
}: SearchInputProps) {
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!value) {
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => setSearching(false), 300);
    return () => window.clearTimeout(timer);
  }, [value]);

  return (
    <div className={`search-box ${searching ? "is-searching" : ""}`} style={{ maxWidth }}>
      <span className="search-box-icon">
        {searching ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
      </span>
      <input
        className="input search-box-input"
        style={compact ? { paddingTop: 6, paddingBottom: 6 } : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          className="search-box-clear"
          onClick={() => onChange("")}
          aria-label="Clear search"
        >
          <X size={13} />
        </button>
      )}
      {searching && <span className="search-shimmer-bar" />}
    </div>
  );
}
