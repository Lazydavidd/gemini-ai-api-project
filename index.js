const express = require('express');
const dotenv = require('dotenv');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');

dotenv.config();
const app = express();
app.use(express.json());

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
// Model 'gemini-1.5-flash' adalah model yang valid. 'gemini-2.0-flash' tidak ada.
// SDK akan otomatis menambahkan 'models/' jika tidak ada.
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

const upload = multer({ dest: 'uploads/' });

const PORT =3000;
app.listen(PORT, () => {
    console.log(`Gemini API listening at http://localhost:${PORT}`);
});

app.post(`/generate-text`, async (req, res) => {
    try {
        const { prompt } = req.body;
        if (!prompt) {
            return res.status(400).json({ error: 'Prompt is required in the request body.' });
        }
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();
        res.json({ generatedText: text });
    } catch (error) {
        console.error('Error in /generate-text:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// List of supported MIME types by Gemini 1.5 Flash
// See official docs for the full list: https://cloud.google.com/vertex-ai/generative-ai/docs/model-reference/gemini
const SUPPORTED_IMAGE_MIME_TYPES = [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/heic',
    'image/heif',
];

app.post(`/generate-from-image`, upload.single('image'), async (req, res) => {
    const filePath = req.file.path;
    const mimeType = req.file.mimetype;

    // Validate image MIME type
    if (!SUPPORTED_IMAGE_MIME_TYPES.includes(mimeType)) {
        fs.unlinkSync(filePath); // Clean up
        return res.status(400).json({
            error: 'Unsupported image type.',
            message: `The uploaded image has a MIME type of '${mimeType}'.`,
            supportedTypes: SUPPORTED_IMAGE_MIME_TYPES
        });
    }

    try {
        const prompt = req.body.prompt || 'describe the image';
        const imagePart = {
            inlineData: {
                data: fs.readFileSync(filePath).toString("base64"),
                mimeType: mimeType,
            },
        };
        
        const result = await model.generateContent([prompt, imagePart]);
        const response = await result.response;
        res.json({ output: response.text() });
    } catch (error) {
        console.error('Error in /generate-from-image:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    }
});

const SUPPORTED_DOC_MIME_TYPES = [
    'application/pdf',
    'text/plain',
    'text/markdown',
    'text/html',
    'text/css',
    'text/csv',
    'text/xml',
    'application/rtf',
    'text/rtf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
    'application/msword', // .doc
];

app.post('/generate-from-document', upload.single('document'), async (req, res) => {
    const filePath = req.file.path;
    const mimeType = req.file.mimetype;
    
    // 1. Validate MIME type
    if (!SUPPORTED_DOC_MIME_TYPES.includes(mimeType)) {
        fs.unlinkSync(filePath); // Clean up the uploaded file
        return res.status(400).json({ 
            error: `Unsupported file type.`,
            message: `The uploaded file has a MIME type of '${mimeType}', which is not supported. Please upload a supported file type.`,
            supportedTypes: SUPPORTED_DOC_MIME_TYPES
        });
    }

    const fileBuffer = fs.readFileSync(filePath);
    const base64 = fileBuffer.toString('base64');
    
    try {
        const documentPart = {
            inlineData: {
                data: base64,
                mimeType: mimeType,
            },
        };
        const result = await model.generateContent(['Analyze this document:', documentPart]);
        const response = await result.response;
        res.json({ output: response.text() });
    } catch (error) {
        console.error('Error in /generate-from-document:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        // Clean up the uploaded file if it still exists
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    }
});

app.post("/generate-from-audio", upload.single("audio"), async (req, res) => {
  const filePath = req.file.path;
  const mimeType = req.file.mimetype; 
  const audioBuffer = fs.readFileSync(filePath);
  const base64Audio = audioBuffer.toString("base64");

  const audioPart = {
    inlineData: {
      data: base64Audio,
      mimeType: mimeType, 
    },
  };

  try {
    const result = await model.generateContent([
      "Analyze this audio:",
      audioPart,
    ]);
    const response = await result.response;
    res.json({ output: response.text() });
  } catch (error) {
    console.error("Error in /generate-from-audio:", error);
    res.status(500).json({ error: "Internal Server Error" });
  } finally {
    fs.unlinkSync(filePath);
  }
});
