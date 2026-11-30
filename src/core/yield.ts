/**
 * Give the browser a chance to repaint between layers. Uses a message-channel
 * task rather than a timer: it runs as soon as pending rendering is done, with
 * no fixed delay.
 */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(null)
  })
}
