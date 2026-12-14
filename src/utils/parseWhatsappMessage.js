const parseWhatsappMessage = (payload) => {
  const { mobile, message } = payload;

  const {
    from,
    from_user_id,
    id: messageId,
    timestamp,
    type,
  } = message;

  const parsedData = {
    mobile,
    from,
    from_user_id,
    messageId,
    timestamp,
    type,
  };

  switch (type) {
    case "text":
      parsedData.text = message.text?.body || "";
      break;

    case "image":
      parsedData.media = {
        mediaId: message.image?.id,
        caption: message.image?.caption || "",
        mimeType: message.image?.mime_type,
        sha256: message.image?.sha256,
        url: message.image?.url,
        base64: message.image?.base64 || "",
      };
      break;

    case "video":
      parsedData.media = {
        mediaId: message.video?.id,
        caption: message.video?.caption || "",
        mimeType: message.video?.mime_type,
        sha256: message.video?.sha256,
        url: message.video?.url,
        // base64: message.video?.base64 || "",
      };
      break;

    case "document":
      parsedData.media = {
        mediaId: message.document?.id,
        filename: message.document?.filename,
        caption: message.document?.caption || "",
        mimeType: message.document?.mime_type,
        sha256: message.document?.sha256,
        url: message.document?.url,
        // base64: message.document?.base64 || "",
      };
      break;

    case "audio":
      parsedData.media = {
        mediaId: message.audio?.id,
        mimeType: message.audio?.mime_type,
        sha256: message.audio?.sha256,
        url: message.audio?.url,
        // base64: message.audio?.base64 || "",
      };
      break;

    case "sticker":
      parsedData.media = {
        mediaId: message.sticker?.id,
        mimeType: message.sticker?.mime_type,
        sha256: message.sticker?.sha256,
        url: message.sticker?.url,
        // base64: message.sticker?.base64 || "",
      };
      break;

    case "gif":
      parsedData.media = {
        mediaId: message.gif?.id,
        caption: message.gif?.caption || "",
        mimeType: message.gif?.mime_type,
        sha256: message.gif?.sha256,
        url: message.gif?.url,
        // base64: message.gif?.base64 || "",
      };
      break;

    default:
      parsedData.rawData = message;
      break;
  }

  return parsedData;
};

module.exports = parseWhatsappMessage;