/** Lightweight safe Markdown renderer for AI Concierge messages (no dangerouslySetInnerHTML). */

function renderInline(text) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={key++} className="inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={key++}>{token.slice(1, -1)}</em>);
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export default function RichMessage({ content }) {
  const lines = String(content || '').split('\n');
  const blocks = [];
  let listBuffer = [];

  const flushList = (idx) => {
    if (listBuffer.length > 0) {
      blocks.push(
        <ul key={`ul-${idx}`} className="rich-list">
          {listBuffer.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      listBuffer = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (line.startsWith('### ')) {
      flushList(idx);
      blocks.push(
        <h4 key={`h-${idx}`} className="rich-heading">
          {renderInline(line.slice(4))}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      flushList(idx);
      blocks.push(
        <h3 key={`h-${idx}`} className="rich-heading">
          {renderInline(line.slice(3))}
        </h3>
      );
    } else if (line.startsWith('> ')) {
      flushList(idx);
      blocks.push(
        <blockquote key={`q-${idx}`} className="rich-quote">
          {renderInline(line.slice(2))}
        </blockquote>
      );
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      listBuffer.push(line.slice(2));
    } else {
      flushList(idx);
      blocks.push(
        <p key={`p-${idx}`} className="rich-para">
          {renderInline(line)}
        </p>
      );
    }
  });
  flushList('end');

  return <div className="rich-msg">{blocks}</div>;
}
