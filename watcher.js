const fs = require('fs');
const path = require('path');
const { publishAvito } = require('./scripts/publish');
const { rename, existsSync, mkdirSync } = require('fs-extra');

const WATCH_DIR = path.join(__dirname, 'inbox');
const PROCESSED_DIR = path.join(__dirname, 'processed');

// التأكد من وجود مجلدات الإدخال والإخراج
if (!existsSync(WATCH_DIR)) mkdirSync(WATCH_DIR);
if (!existsSync(PROCESSED_DIR)) mkdirSync(PROCESSED_DIR);

console.log(`بدء مراقبة مجلد: ${WATCH_DIR}`);

// الدالة المسؤولة عن معالجة الملفات الجديدة
const processNewFile = async (fileName) => {
    const jsonPath = path.join(WATCH_DIR, fileName);
    if (!fileName.endsWith('.json') || !existsSync(jsonPath)) {
        return; // تجاهل الملفات غير JSON أو التي اختفت
    }

    console.log(`تم اكتشاف JSON جديد: ${path.relative(__dirname, jsonPath)}`);
    
    // تنفيذ عملية النشر
    try {
        await publishAvito(jsonPath); // هذا يرمي خطأ إذا فشل

        // نقل الملف إلى مجلد processed بعد النجاح فقط
        const newPath = path.join(PROCESSED_DIR, fileName);
        await rename(jsonPath, newPath);
        console.log(`✔ تم النشر بنجاح. نقل الملف إلى: ${path.relative(__dirname, newPath)}`);
        
    } catch (error) {
        // إذا فشل النشر، يبقى الملف في inbox للمراجعة
        console.error(`❌ فشل النشر بسبب: ${error.message}. الملف باقٍ في مجلد inbox للمراجعة.`);
    }
};

// فحص المجلد عند البدء
fs.readdir(WATCH_DIR, (err, files) => {
    if (err) return console.error('خطأ في قراءة المجلد:', err.message);
    files.forEach(processNewFile);
});

// مراقبة التغييرات في المجلد
fs.watch(WATCH_DIR, (eventType, fileName) => {
    if (eventType === 'rename' && fileName) {
        // نعطي النظام فرصة لكتابة الملف بالكامل
        setTimeout(() => {
            processNewFile(fileName).catch(console.error);
        }, 500); 
    }
});