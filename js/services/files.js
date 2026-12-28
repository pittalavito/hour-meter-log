/**
 * Hands a text file to the user: share sheet on phones, download elsewhere.
 * Throws if the user cancels or it is not possible.
 */
export async function saveTextFile(filename, text, type) {
  if (window.claude) return saveFromClaudePage(filename, text, type);

  const file = new File([text], filename, { type });
  const isPhone = matchMedia('(pointer: coarse)').matches;
  if (isPhone && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
  }

  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

async function saveFromClaudePage(filename, text, type) {
  const downloads = await window.claude.use('downloads');
  if (!downloads) throw new Error('Downloads not available here');
  await downloads.save({ filename, data: new Blob([text], { type }) });
}
