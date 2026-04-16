export default function SettingsView({
  dark,
  onToggleTheme,
  leftWidth,
  rightWidth,
  onLeftWidthChange,
  onRightWidthChange,
  onReset,
}: {
  dark: boolean;
  onToggleTheme: () => void;
  leftWidth: number;
  rightWidth: number;
  onLeftWidthChange: (v: number) => void;
  onRightWidthChange: (v: number) => void;
  onReset?: () => void;
}) {
  return (
    <div className="w-full h-full flex items-start justify-center p-3 sm:p-6">
      <div className="w-full max-w-2xl bg-white/80 dark:bg-gray-800/70 backdrop-blur-sm border border-gray-200 dark:border-gray-700 rounded-xl p-4 sm:p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4">Settings</h2>

        <div className="space-y-6">
          <section>
            <h3 className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">Appearance</h3>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm text-gray-800 dark:text-gray-100">Dark mode</div>
                <div className="text-xs text-gray-500 dark:text-gray-400">Toggle dark theme</div>
              </div>
              <button
                role="switch"
                aria-checked={dark}
                onClick={onToggleTheme}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors border ${
                  dark
                    ? "bg-gray-800 border-gray-700"
                    : "bg-gray-200 border-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                    dark ? "translate-x-5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </section>

          <section>
            <h3 className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">Layout</h3>
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400">Left panel width: {Math.round(leftWidth)} px</label>
                <input
                  type="range"
                  min={180}
                  max={500}
                  value={leftWidth}
                  onChange={(e) => onLeftWidthChange(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400">Right panel width: {Math.round(rightWidth)} px</label>
                <input
                  type="range"
                  min={260}
                  max={640}
                  value={rightWidth}
                  onChange={(e) => onRightWidthChange(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          </section>

          <div className="flex justify-end gap-2">
            {onReset && (
              <button
                onClick={onReset}
                className="px-3 py-1.5 rounded-lg text-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                Reset defaults
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
