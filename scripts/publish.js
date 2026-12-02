const fs = require('fs');
const puppeteer = require('puppeteer');
const path = require('path');

const PUPPETEER_USER_DATA_DIR = path.join(__dirname, '../user_data');

async function publishAvito(jsonPath) {
    let browser;
    try {
        const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

        // 1. Démarrage du navigateur
        browser = await puppeteer.launch({ 
            headless: false, 
            userDataDir: PUPPETEER_USER_DATA_DIR,
            ignoreDefaultArgs: ['--enable-automation'],
            defaultViewport: null 
        });
        
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        
        // 2. Navigation
        await page.goto('https://www.avito.ma/ar/ad/insert/1', { waitUntil: 'domcontentloaded' });

        // 3. Vérification de la connexion
        if (page.url().includes('signin')) {
            console.error('❌ **يجب تسجيل الدخول يدوياً الآن لمرة واحدة** في نافذة المتصفح المفتوحة، ثم إغلاق PowerShell وإعادة التشغيل.');
            await browser.close(); 
            return; 
        }

        console.log('✅ تم الوصول إلى صفحة النشر بنجاح. بدء ملء الحقول.');

        // 4. Remplissage du Titre (qui a réussi)
        console.log('--- محاولة ملء العنوان ---');

        const titleSelectors = [
            'input[placeholder*="عنوان"]', 
            'input[name="subject"]', 
        ];
        
        let titleElement = null;
        let success = false;
        
        for (const selector of titleSelectors) {
            try {
                titleElement = await page.waitForSelector(selector, { timeout: 3000 });
                if (titleElement) {
                    await titleElement.type(data.title || '', { delay: 50 });
                    console.log(`✔ تم ملء العنوان بنجاح باستخدام المُحدد: ${selector}`);
                    success = true;
                    break;
                }
            } catch (e) {
                continue;
            }
        }

        if (!success) {
            throw new Error('فشل العثور على حقل العنوان باستخدام جميع المُحددات المعروفة.');
        }


// 5. اختيار الفئة (الاعتماد على data-testid والمُحددات النصية)
        console.log('--- محاولة اختيار الفئة ---');

        // 5-1. النقر على زر الفئة الرئيسي لفتح القائمة الجانبية (الأكثر استقرارًا: استخدام data-testid)
        const selector_trigger = '[data-testid="categoryTrigger"]';

        try {
            await page.waitForSelector(selector_trigger, { timeout: 10000 });
            await page.click(selector_trigger);
            console.log('✔ تم النقر على زر اختيار الفئة بنجاح باستخدام data-testid.');
            await page.waitForTimeout(1000); 
        } catch (e) {
            throw new Error(`❌ فشل الأتمتة: فشل في النقر على زر اختيار الفئة. المُحدد المستخدم: ${selector_trigger}. رسالة الخطأ: ${e.message}`);
        }


        // 5-2. النقر على الخطوات الوسيطة والنهائية (يجب أن تتطابق مع التسلسل الهرمي الدقيق لإعلانك).
        
        // ***** عدّل هذه النصوص لتعكس فئة إعلانك الفعلية إذا لم تكن عقاراً *****
        const intermediateCategory1 = 'أفيتو للعقار'; 
        const intermediateCategory2 = 'شقق';           
        const finalCategoryText = data.mainCategoryText; // يُفترض أن هذه القيمة تأتي من ملف JSON مثل "شقق للبيع" 

        try {
            // النقر على الفئة الوسيطة الأولى:
            let selector1 = `xpath///span[text()='${intermediateCategory1}']`;
            await page.waitForSelector(selector1, { timeout: 5000 });
            await page.click(selector1);
            console.log(`✔ تم النقر على الفئة الوسيطة الأولى: ${intermediateCategory1}`);
            await page.waitForTimeout(500);

            // النقر على الفئة الوسيطة الثانية:
            let selector2 = `xpath///span[text()='${intermediateCategory2}']`;
            await page.waitForSelector(selector2, { timeout: 5000 });
            await page.click(selector2);
            console.log(`✔ تم النقر على الفئة الوسيطة الثانية: ${intermediateCategory2}`);
            await page.waitForTimeout(500);

            // النقر على الفئة النهائية: (نستخدم مُحدد مرن لاستهداف النص سواء كان في <div> أو <span>)
            let finalSelector = `xpath///div[text()='${finalCategoryText}'] | xpath///span[text()='${finalCategoryText}']`;
            await page.waitForSelector(finalSelector, { timeout: 10000 });
            await page.click(finalSelector);
            console.log(`✔ تم اختيار الفئة النهائية: ${finalCategoryText}`);
            
        } catch (e) {
            throw new Error(`❌ فشل النشر بسبب: فشل في التنقل داخل قائمة الفئات. تأكد من أن تسلسل الفئات (${intermediateCategory1} -> ${intermediateCategory2} -> ${finalCategoryText}) صحيح. رسالة الخطأ: ${e.message}`);
        }

        // 6. Sélection de la Ville - Secteur (Utilisation des labels français)
        console.log('--- محاولة اختيار المدينة ---');
        
        // 6-1. Cliquer sur le champ "Ville - Secteur" pour ouvrir le panneau latéral
        const locationClickXPath = `xpath///div[contains(text(), 'Ville - Secteur')]/following-sibling::div[1]`;

        let locationClickElement;
        try {
            locationClickElement = await page.waitForSelector(locationClickXPath, { timeout: 10000 });
        } catch (e) {
            console.warn("⚠️ فشل المُحدد الأول. نجرب النقر على عنصر القيمة الافتراضية.");
            // Essayer de cliquer sur le parent du texte "Sélectionner"
            const fallbackSelector = "xpath///div[contains(text(), 'Sélectionner')]/parent::*";
            locationClickElement = await page.waitForSelector(fallbackSelector, { timeout: 5000 });
        }
        
        await locationClickElement.click();
        console.log('✔ تم النقر على زر اختيار الموقع بنجاح. انتظار ظهور القائمة الجانبية...');
        await page.waitForTimeout(1000); 
        
        // 6-2. Clics intermédiaires (Ville et Secteur)
        const cityText = data.city; // Expected "مراكش"
        let cityXPath = `xpath///div[contains(text(), '${cityText}')] | xpath///span[contains(text(), '${cityText}')]`;
        try {
            // Cliquer sur la Ville (ex: مراكش)
            await page.waitForSelector(cityXPath, { timeout: 5000 });
            const cityElement = await page.$(cityXPath);
            
            if (cityElement) {
                await cityElement.click();
                console.log(`✔ تم اختيار المدينة: ${cityText}`);
                await page.waitForTimeout(500);

                // Cliquer sur le Secteur (ex: كيليز)
                const districtText = data.district;
                let districtXPath = `xpath///div[contains(text(), '${districtText}')] | xpath///span[contains(text(), '${districtText}')]`;
                await page.waitForSelector(districtXPath, { timeout: 5000 });
                const districtElement = await page.$(districtXPath);
                
                if (districtElement) {
                    await districtElement.click();
                    console.log(`✔ تم اختيار الحي: ${districtText}`);
                } else {
                    throw new Error(`لم يتم العثور على الحي المطلوب: ${districtText}`);
                }
            } else {
                throw new Error(`لم يتم العثور على المدينة المطلوبة: ${cityText}`);
            }
        } catch (e) {
            throw new Error(`فشل النقر على المدينة/الحي: ${e.message}`);
        }
        
        
        // 7. Cliquer sur le bouton "Continuer"
        await page.click('button[type="submit"]');
        
        
        // 8. Remplissage de la Description et du Prix (Écran suivant)
        await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 });
        
        console.log('--- محاولة ملء الوصف والسعر في الشاشة التالية ---');
        
        const descriptionSelector = 'textarea[data-testid="ad-description"], textarea[name="body"]';
        const priceSelector = 'input[data-testid="price-input"], input[name="price"]';
        
        if (await page.$(descriptionSelector) !== null) {
            await page.type(descriptionSelector, data.description || '', { delay: 50 });
            console.log('✔ تم ملء الوصف بنجاح.');
        }

        if (await page.$(priceSelector) !== null) {
            await page.type(priceSelector, (data.price || '').toString(), { delay: 50 });
            console.log('✔ تم ملء السعر بنجاح.');
        }
        
        
        // 9. Téléchargement des Photos
        if (data.images && data.images.length > 0) {
            console.log('جارٍ رفع الصور...');
            for (const img of data.images) {
                const fileUpload = await page.$('input[type="file"]');
                const imagePath = path.join(__dirname, '../images/', img);
                if (fs.existsSync(imagePath)) {
                    await fileUpload.uploadFile(imagePath);
                    await page.waitForTimeout(1500);
                } else {
                    console.warn(`⚠️ لم يتم العثور على ملف الصورة: ${img}`);
                }
            }
        }

        // 10. Fermeture du navigateur (seulement si tout est réussi)
        await browser.close(); 
        console.log('✔ اكتمل ملء جميع البيانات. تم إغلاق المتصفح.');

    } catch (error) {
        // **المتصفح الآن يبقى مفتوحاً في حالة الفشل للمراجعة اليدوية**
        console.error('❌ فشل الأتمتة:', error.message);
        if (browser) {
            console.log('تم ترك المتصفح مفتوحاً لمراجعة سبب الخطأ يدوياً.');
        }
        // إظهار الخطأ لملف watcher.js
        throw error;
    }
}

module.exports = { publishAvito };