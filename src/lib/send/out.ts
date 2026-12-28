export type SendOutcome = "shared" | "cancelled" | "copied" | "failed";

type Device = { share?: (data: ShareData) => Promise<void>; clipboard?: Pick<Clipboard, "writeText"> };

/**
 * Hands the text to the device's share sheet, or copies it where there is none or the sheet fails. Only the text: given a title
 * too, chat apps such as WhatsApp put it before the text, which already starts with it. Call it straight from the tap, with
 * nothing awaited before it: Safari opens the sheet only while the tap still counts.
 */
export async function sendOut(data: { text: string }, device: Device = navigator): Promise<SendOutcome> {
  if (device.share) {
    try {
      await device.share(data);
      return "shared";
    } catch (e) {
      // Closing the sheet is the person changing their mind, not a failure.
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    }
  }
  try {
    await device.clipboard!.writeText(data.text);
    return "copied";
  } catch {
    return "failed";
  }
}
