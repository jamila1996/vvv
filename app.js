// ============================================
// AI VIDEO GENERATOR - REPLICATE API
// ============================================

// DOM Elements
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');
const apiStatus = document.getElementById('apiStatus');

const tabs = document.querySelectorAll('.tab-btn');
const videoPrompt = document.getElementById('videoPrompt');
const videoModel = document.getElementById('videoModel');
const videoDuration = document.getElementById('videoDuration');
const generateVideoBtn = document.getElementById('generateVideoBtn');
const videoResults = document.getElementById('videoResults');
const videoPlayer = document.getElementById('videoPlayer');
const downloadVideoBtn = document.getElementById('downloadVideoBtn');
const resetVideoBtn = document.getElementById('resetVideoBtn');

const imagePrompt = document.getElementById('imagePrompt');
const imageStyle = document.getElementById('imageStyle');
const imageSize = document.getElementById('imageSize');
const generateImageBtn = document.getElementById('generateImageBtn');
const imageResults = document.getElementById('imageResults');
const imageDisplay = document.getElementById('imageDisplay');
const downloadImageBtn = document.getElementById('downloadImageBtn');
const resetImageBtn = document.getElementById('resetImageBtn');

const imageUpload = document.getElementById('imageUpload');
const previewImage = document.getElementById('previewImage');
const imagePreview = document.getElementById('imagePreview');
const removeImageBtn = document.getElementById('removeImageBtn');
const uploadArea = document.getElementById('uploadArea');

const loadingIndicator = document.getElementById('loadingIndicator');
const loadingText = document.getElementById('loadingText');
const statusMessage = document.getElementById('statusMessage');

let uploadedImageData = null;
let savedApiKey = localStorage.getItem('replicate_api_key') || '';

// API Key Management
if (savedApiKey) {
    apiKeyInput.value = savedApiKey;
    updateApiStatus(true, '✅ API key loaded');
}

saveApiKeyBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    if (key && key.startsWith('r8_')) {
        localStorage.setItem('replicate_api_key', key);
        savedApiKey = key;
        updateApiStatus(true, '✅ API key saved!');
    } else {
        updateApiStatus(false, '❌ Invalid key. Must start with "r8_"');
    }
});

function updateApiStatus(isValid, message) {
    apiStatus.textContent = message;
    apiStatus.className = `api-status ${isValid ? 'success' : 'error'}`;
}

// Tabs
tabs.forEach(tab => {
    tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const tabId = tab.dataset.tab;
        document.getElementById('videoTab').classList.toggle('active', tabId === 'video');
        document.getElementById('imageTab').classList.toggle('active', tabId === 'image');
        videoResults.style.display = 'none';
        imageResults.style.display = 'none';
        hideStatus();
    });
});

// Image Upload
uploadArea.addEventListener('click', () => imageUpload.click());
imageUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleImageFile(file);
});

function handleImageFile(file) {
    if (!file.type.startsWith('image/')) {
        showStatus('Please upload an image.', 'error');
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        showStatus('Image too large. Max 5MB.', 'error');
        return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
        uploadedImageData = event.target.result;
        previewImage.src = uploadedImageData;
        imagePreview.style.display = 'flex';
        uploadArea.style.display = 'none';
        showStatus('✅ Image uploaded!', 'success');
    };
    reader.readAsDataURL(file);
}

removeImageBtn.addEventListener('click', () => {
    uploadedImageData = null;
    imagePreview.style.display = 'none';
    uploadArea.style.display = 'block';
    imageUpload.value = '';
});

// Video Generation
generateVideoBtn.addEventListener('click', async () => {
    const prompt = videoPrompt.value.trim();
    const model = videoModel.value;
    const duration = parseInt(videoDuration.value);

    if (!savedApiKey) {
        showStatus('❌ Enter your Replicate API key first!', 'error');
        return;
    }
    if (!prompt) {
        showStatus('Please describe what should happen.', 'error');
        return;
    }
    if (!uploadedImageData) {
        showStatus('Please upload an image first.', 'error');
        return;
    }

    showLoading('🎬 Generating video... 1-2 minutes');

    try {
        const base64Data = uploadedImageData.split(',')[1];
        
        const modelMap = {
            'wan': 'wan/wan-video',
            'stable-video': 'stability-ai/stable-video-diffusion',
            'zeroscope': 'cerspense/zeroscope'
        };
        const modelId = modelMap[model] || modelMap['wan'];

        // Replicate API call
        const response = await fetch('https://api.replicate.com/v1/predictions', {
            method: 'POST',
            headers: {
                'Authorization': `Token ${savedApiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                version: modelId,
                input: {
                    image: base64Data,
                    prompt: prompt,
                    duration: duration,
                    fps: 24,
                    size: '768x512'
                }
            })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'API request failed');

        // Poll for results
        let status = 'processing';
        let attempts = 0;
        const maxAttempts = 60;

        while (status === 'processing' && attempts < maxAttempts) {
            await new Promise(resolve => setTimeout(resolve, 5000));
            
            const statusResponse = await fetch(`https://api.replicate.com/v1/predictions/${data.id}`, {
                headers: { 'Authorization': `Token ${savedApiKey}` }
            });
            
            const statusData = await statusResponse.json();
            status = statusData.status;
            
            if (status === 'succeeded') {
                const output = statusData.output;
                const videoUrl = typeof output === 'string' ? output : 
                                Array.isArray(output) ? output[0] : 
                                output?.video || output?.url || 'https://replicate.com/output/' + data.id;
                
                videoPlayer.src = videoUrl;
                videoResults.style.display = 'block';
                showStatus('✅ Video generated!', 'success');
                hideLoading();
                return;
            } else if (status === 'failed') {
                throw new Error(statusData.error || 'Generation failed');
            }
            attempts++;
        }

        throw new Error('Timeout - generation took too long');

    } catch (error) {
        showStatus(`❌ ${error.message}`, 'error');
        hideLoading();
    }
});

// Image Generation
generateImageBtn.addEventListener('click', async () => {
    const prompt = imagePrompt.value.trim();
    if (!prompt) {
        showStatus('Please describe your image.', 'error');
        return;
    }

    showLoading('🎨 Generating image...');

    try {
        const style = imageStyle.value;
        const size = imageSize.value;
        const encodedPrompt = encodeURIComponent(`${prompt}, style: ${style}`);
        const imageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${size}&height=${size}&nologo=true&_=${Date.now()}`;
        
        imageDisplay.src = imageUrl;
        imageDisplay.onload = () => {
            imageResults.style.display = 'block';
            showStatus('✅ Image generated!', 'success');
            hideLoading();
        };
        imageDisplay.onerror = () => {
            throw new Error('Failed to load image.');
        };
    } catch (error) {
        showStatus(`❌ ${error.message}`, 'error');
        hideLoading();
    }
});

// Download & Reset
downloadVideoBtn.addEventListener('click', () => {
    const url = videoPlayer.src;
    if (url) {
        const link = document.createElement('a');
        link.href = url;
        link.download = `video_${Date.now()}.mp4`;
        link.click();
    }
});

downloadImageBtn.addEventListener('click', () => {
    const url = imageDisplay.src;
    if (url) {
        const link = document.createElement('a');
        link.href = url;
        link.download = `image_${Date.now()}.png`;
        link.click();
    }
});

resetVideoBtn.addEventListener('click', () => {
    videoResults.style.display = 'none';
    videoPlayer.src = '';
    hideStatus();
});

resetImageBtn.addEventListener('click', () => {
    imageResults.style.display = 'none';
    imageDisplay.src = '';
    hideStatus();
});

// UI Helpers
function showLoading(message) {
    loadingIndicator.style.display = 'block';
    loadingText.textContent = message;
    generateVideoBtn.disabled = true;
    generateImageBtn.disabled = true;
    hideStatus();
}

function hideLoading() {
    loadingIndicator.style.display = 'none';
    generateVideoBtn.disabled = false;
    generateImageBtn.disabled = false;
}

function showStatus(message, type = 'info') {
    statusMessage.textContent = message;
    statusMessage.className = `status ${type}`;
    statusMessage.style.display = 'block';
}

function hideStatus() {
    statusMessage.style.display = 'none';
    statusMessage.className = 'status';
}

// Init
console.log('🎬 AI Video Generator loaded!');