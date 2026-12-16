import words from '../../tools/soft-hyphens/words.json' with { type: 'json' };

const shy = '\u00ad';
export const softHyphenWords = new Map(Object.entries(words).map(([word, broken]) => [
  word.toLowerCase(), broken.split(shy).map(part => [...part].length),
]));
export const wordPattern = /\p{L}+(?:(?:\u00ad|&shy;)\p{L}+)*/giu;

export function addSoftHyphens(text, locale) {
  return text.replace(wordPattern, word => {
    const letters = [...word.replace(/\u00ad|&shy;/gi, '')];
    if (letters.length < (locale === 'en' ? 16 : 14)) return word;
    const parts = softHyphenWords.get(letters.join('').toLowerCase());
    if (!parts) return word;
    let offset = 0;
    return parts.map(length => {
      const part = letters.slice(offset, offset + length).join('');
      offset += length;
      return part;
    }).join(shy);
  });
}

export const stripSoftHyphens = text => text.replace(/\u00ad|&shy;/gi, '');
