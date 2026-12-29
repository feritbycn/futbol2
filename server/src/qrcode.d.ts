declare module 'qrcode' { const QR: { toString(text: string, o?: Record<string, unknown>): Promise<string> }; export default QR; }
