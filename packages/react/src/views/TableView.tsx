export default function TableView({ data }: { data: any }) {
  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-100/30 dark:border-gray-700/30 rounded-xl shadow-sm p-6 md:p-8 w-full max-w-5xl mx-auto">
      <h3 className="font-semibold mb-3 text-gray-900 dark:text-gray-100">{data.title}</h3>
      <table className="w-full text-sm border-collapse">
        <thead className="bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300">
          <tr>
            {data.fields.map((f: string) => (
              <th key={f} className="p-2 text-left border-b border-gray-200 dark:border-gray-700">
                {f}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="text-gray-800 dark:text-gray-200">
          {data.rows.map((row: string[], i: number) => (
            <tr key={i} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700/30">
              {row.map((cell, j) => (
                <td key={j} className="p-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
