// The Content-Disposition value for a downloaded message file: always an attachment, with an ASCII fallback name and the
// full name in the RFC 5987 form. The name was checked on the way in (no path, no control character); it is encoded here
// again so a stored name can never break out of the header.
export function attachmentDisposition(name: string) {
  const fallback = name.replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 120) || 'file';
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
