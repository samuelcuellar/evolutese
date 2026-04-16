type TextViewProps = {
  content: string;
  isHtml?: boolean;
  title?: string;
};

export default function TextView({ content, isHtml, title }: TextViewProps) {
  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-100/30 dark:border-gray-700/30 rounded-xl p-6 md:p-8 shadow-sm w-full max-w-4xl md:max-w-5xl mx-auto">
      {title && <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">{title}</h2>}
      {isHtml ? (
        <div
          className="text-gray-800 dark:text-gray-200"
          dangerouslySetInnerHTML={{ __html: content }}
        />
      ) : (
        <p className="text-gray-800 dark:text-gray-200 leading-relaxed">{content}</p>
      )}
    </div>
  );
}
