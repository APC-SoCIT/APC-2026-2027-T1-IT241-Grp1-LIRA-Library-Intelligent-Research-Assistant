import { BadGatewayException } from '@nestjs/common';

/** Decode source bytes before DOM parsing or summary extraction. */
export function decodeResourceText(bytes: Buffer, mediaType: string, headerCharset?: string): string {
  const prefix = bytes.subarray(0, 8192).toString('ascii');
  const declared = mediaType === 'text/html'
    ? prefix.match(/charset\s*=\s*["']?([^\s"'/>;]+)/i)?.[1] : undefined;
  const charset = bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])) ? 'utf-8'
    : bytes.subarray(0, 2).equals(Buffer.from([0xff, 0xfe])) ? 'utf-16le'
    : bytes.subarray(0, 2).equals(Buffer.from([0xfe, 0xff])) ? 'utf-16be'
    : headerCharset || declared || 'utf-8';
  try { return new TextDecoder(charset, { fatal: true }).decode(bytes); }
  catch { throw new BadGatewayException('The reading file has an unsupported or invalid character encoding.'); }
}
