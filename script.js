/**
 * AI-Стратег: Выбор ЦА
 * Веб-приложение для анализа целевой аудитории с использованием AI
 * 
 * Автор: Байлов Илья Олегович
 * Email: baylov.nsk@gmail.com
 * Телефон: +77470835033
 * 
 * Copyright (c) 2025 Байлов Илья Олегович
 * Все права защищены
 */

// Конфигурация
const DEEPSEEK_API_KEY = 'sk-7b2a836645544a9881400e955932b3bc';
const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

// Конфигурация весов для скоринга
const scoringWeights = {
    pain: 0.4,
    payment: 0.4,
    competition: 0.2
};

// Тип формулы скоринга: 'weighted' или 'smart'
const scoringFormula = 'smart'; // 'smart' = pain * payment / (competition + 1)

// Глобальные переменные
const appState = {
    currentStep: 1,
    profession: '',
    goal: '',
    selectedAudiences: [],
    topSegments: [],
    deepAnalysis: null,
    strategy: null,
    scoring: {}
};

// Система сохранения данных
const DataManager = {
    // Автор: Байлов Илья Олегович (baylov.nsk@gmail.com)
    // Copyright (c) 2025 Байлов Илья Олегович
    saveState() {
        try {
            localStorage.setItem('ca_analyzer_state', JSON.stringify(appState));
            console.log('State saved successfully');
            NotificationManager.show('Прогресс сохранен', 'success', 2000);
        } catch (error) {
            console.error('Failed to save state:', error);
            NotificationManager.show('Ошибка сохранения', 'error');
        }
    },

    loadState() {
        try {
            const saved = localStorage.getItem('ca_analyzer_state');
            if (saved) {
                const parsed = JSON.parse(saved);
                Object.assign(appState, parsed);
                console.log('State loaded successfully');
                return true;
            }
        } catch (error) {
            console.error('Failed to load state:', error);
        }
        return false;
    },

    clearState() {
        try {
            localStorage.removeItem('ca_analyzer_state');
            console.log('State cleared successfully');
        } catch (error) {
            console.error('Failed to clear state:', error);
        }
    },

    saveAnalysis(audience, analysis) {
        try {
            const key = `analysis_${audience}_${appState.profession}_${appState.goal}`;
            localStorage.setItem(key, JSON.stringify(analysis));
            console.log('Analysis saved for:', audience);
        } catch (error) {
            console.error('Failed to save analysis:', error);
        }
    },

    loadAnalysis(audience) {
        try {
            const key = `analysis_${audience}_${appState.profession}_${appState.goal}`;
            const saved = localStorage.getItem(key);
            return saved ? JSON.parse(saved) : null;
        } catch (error) {
            console.error('Failed to load analysis:', error);
            return null;
        }
    }
};

// Управление темой
// Автор: Байлов Илья Олегович (baylov.nsk@gmail.com)
class ThemeManager {
    static init() {
        // Загружаем сохраненную тему
        const savedTheme = localStorage.getItem('theme') || 'light';
        this.setTheme(savedTheme);
        
        // Добавляем обработчик для кнопки переключения
        const themeToggle = document.getElementById('theme-toggle');
        
        if (themeToggle) {
            themeToggle.addEventListener('click', () => {
                const currentTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
                const newTheme = currentTheme === 'light' ? 'dark' : 'light';
                this.setTheme(newTheme);
            });
        }
    }
    
    static setTheme(theme) {
        if (theme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
        
        this.updateThemeIcon(theme);
        localStorage.setItem('theme', theme);
    }
    
    static updateThemeIcon(theme) {
        const icon = document.getElementById('theme-icon');
        
        if (!icon) return;
        
        if (theme === 'dark') {
            // Солнце для темной темы
            icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"></path>';
        } else {
            // Луна для светлой темы
            icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"></path>';
        }
    }
}

// Кэш для API результатов
let apiCache = {
    targetAudiences: {},
    scoring: {},
    deepAnalysis: {},
    strategy: {}
};

// Утилиты для работы с API
// Автор: Байлов Илья Олегович (baylov.nsk@gmail.com)
class DeepSeekAPI {
    // Функция для очистки и парсинга JSON от DeepSeek
    static parseDeepSeekJSON(response) {
        console.log('Raw response:', response);
        console.log('Response type:', typeof response);
        console.log('Response length:', response ? response.length : 'null/undefined');
        console.log('Response starts with:', response ? response.substring(0, 100) : 'null/undefined');
        console.log('Response ends with:', response ? response.substring(Math.max(0, response.length - 100)) : 'null/undefined');
        
        try {
            return JSON.parse(response);
        } catch (error) {
            console.log('First parse failed, cleaning...');
            
            let cleanedResponse = response.trim();
            
            // Удаляем лишние символы в начале и конце
            cleanedResponse = cleanedResponse.replace(/^[`\s]+|[`\s]+$/g, '');
            
            // Удаляем markdown код блоки
            cleanedResponse = cleanedResponse.replace(/```json\s*/g, '');
            cleanedResponse = cleanedResponse.replace(/```\s*$/g, '');
            
            // Исправляем запятые
            cleanedResponse = cleanedResponse.replace(/,(\s*[}\]])/g, '$1');
            cleanedResponse = cleanedResponse.replace(/,(\s*})/g, '$1');
            cleanedResponse = cleanedResponse.replace(/,(\s*\])/g, '$1');
            cleanedResponse = cleanedResponse.replace(/^,+/, '');
            cleanedResponse = cleanedResponse.replace(/,+$/, '');
            
            console.log('Cleaned response:', cleanedResponse);
            
            try {
                return JSON.parse(cleanedResponse);
            } catch (secondError) {
                console.log('Second parse failed, trying object parsing...');
                
                // Ищем JSON объект в тексте и пытаемся его завершить
                const objectMatch = response.match(/\{[\s\S]*\}/);
                if (objectMatch) {
                    try {
                        let objectStr = objectMatch[0];
                        
                        // Проверяем, завершен ли объект
                        let braceCount = 0;
                        let inString = false;
                        let escapeNext = false;
                        
                        for (let i = 0; i < objectStr.length; i++) {
                            const char = objectStr[i];
                            
                            if (escapeNext) {
                                escapeNext = false;
                                continue;
                            }
                            
                            if (char === '\\') {
                                escapeNext = true;
                                continue;
                            }
                            
                            if (char === '"' && !escapeNext) {
                                inString = !inString;
                                continue;
                            }
                            
                            if (!inString) {
                                if (char === '{') braceCount++;
                                if (char === '}') braceCount--;
                            }
                        }
                        
                        // Если объект не завершен, пытаемся его завершить
                        if (braceCount > 0) {
                            objectStr += '}'.repeat(braceCount);
                        }
                        
                        // Очищаем от лишних запятых
                        objectStr = objectStr.replace(/,(\s*[}\]])/g, '$1');
                        objectStr = objectStr.replace(/,(\s*})/g, '$1');
                        
                        console.log('Extracted and completed object:', objectStr);
                        return JSON.parse(objectStr);
                    } catch (objectError) {
                        console.log('Object parsing failed:', objectError);
                    }
                }
                
                // Ищем JSON массив в тексте
                const arrayMatch = response.match(/\[[\s\S]*\]/);
                if (arrayMatch) {
                    try {
                        const arrayStr = arrayMatch[0];
                        let cleanArray = arrayStr.replace(/,(\s*\])/g, '$1');
                        console.log('Extracted array:', cleanArray);
                        const parsedArray = JSON.parse(cleanArray);
                        console.log('Successfully parsed array:', parsedArray);
                        return parsedArray;
                    } catch (arrayError) {
                        console.log('Array parsing failed:', arrayError);
                    }
                }
                
                // Попытка извлечь структурированные данные из текста
                const lines = response.split('\n').filter(line => line.trim());
                const result = lines.map(line => {
                    let cleanLine = line.trim();
                    cleanLine = cleanLine.replace(/^["\s,]+|["\s,]+$/g, '');
                    return cleanLine;
                }).filter(line => line.length > 0);
                
                console.log('Fallback result:', result);
                return result;
            }
        }
    }

    static async callAPI(messages, model = 'deepseek-chat') {
        try {
            const response = await fetch(DEEPSEEK_API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
                },
                body: JSON.stringify({
                    model: model,
                    messages: messages,
                    max_tokens: 2000,
                    temperature: 0.3
                })
            });

            if (!response.ok) {
                throw new Error(`API Error: ${response.status}`);
            }

            const data = await response.json();
            return data.choices[0].message.content.trim();
        } catch (error) {
            console.error('API Error:', error);
            throw error;
        }
    }



    // Шаг 2: Генерация гипотез ЦА с обоснованием
    static async getTargetAudiencesWithReasoning(profession, goal) {
        const cacheKey = `${profession}_${goal}`;
        if (apiCache.targetAudiences[cacheKey]) {
            return apiCache.targetAudiences[cacheKey];
        }

        const goalDescriptions = {
            'sell-course': 'продать онлайн-курс',
            'find-clients': 'найти клиентов на личные консультации',
            'brand-awareness': 'повысить узнаваемость бренда',
            'sell-product': 'продать физический товар',
            'build-community': 'построить сообщество',
            'monetize-expertise': 'монетизировать экспертность'
        };

        const messages = [
            {
                role: 'system',
                content: 'Ты стратегический консультант по маркетингу. ВАЖНО: Верни ТОЛЬКО валидный JSON массив с 5-7 объектами. БЕЗ лишних запятых, БЕЗ комментариев, БЕЗ дополнительного текста. Строго следуй формату: [{"audience":"название ЦА","reasoning":"краткое обоснование почему эта ЦА подходит (2-3 предложения)","potential":"высокий/средний/низкий потенциал"}]'
            },
            {
                role: 'user',
                content: `Определи 5-7 потенциальных целевых аудиторий для профессии "${profession}" с целью ${goalDescriptions[goal]}. Для каждой ЦА дай краткое обоснование, почему она подходит. ОТВЕТЬ ТОЛЬКО JSON МАССИВОМ без дополнительного текста.`
            }
        ];

        const response = await this.callAPI(messages, 'deepseek-chat');
        const result = this.parseDeepSeekJSON(response);
        
        // Проверяем, что результат является массивом
        if (Array.isArray(result)) {
            console.log('Successfully parsed target audiences array:', result);
            apiCache.targetAudiences[cacheKey] = result;
            return result;
        } else {
            console.error('Expected array but got:', typeof result, result);
            // Fallback - возвращаем пустой массив
            return [];
        }
    }

    // Шаг 3: Получение подсказок для скоринга
    static async getScoringHints(audience, profession, goal) {
        const cacheKey = `${audience}_${profession}_${goal}`;
        if (apiCache.scoring[cacheKey]) {
            return apiCache.scoring[cacheKey];
        }

        const goalDescriptions = {
            'sell-course': 'продать онлайн-курс',
            'find-clients': 'найти клиентов на личные консультации',
            'brand-awareness': 'повысить узнаваемость бренда',
            'sell-product': 'продать физический товар',
            'build-community': 'построить сообщество',
            'monetize-expertise': 'монетизировать экспертность'
        };

        const messages = [
            {
                role: 'system',
                content: 'Ты эксперт по оценке рыночных сегментов. ВАЖНО: Верни ТОЛЬКО валидный JSON объект с автоматическими оценками. БЕЗ лишних запятых, БЕЗ комментариев, БЕЗ дополнительного текста. Строго следуй формату: {"pain_score":число_от_1_до_10,"payment_score":число_от_1_до_10,"competition_score":число_от_1_до_10,"pain_reason":"краткое обоснование оценки боли","payment_reason":"краткое обоснование платежеспособности","competition_reason":"краткое обоснование конкуренции"}'
            },
            {
                role: 'user',
                content: `Оцени сегмент "${audience}" для профессии "${profession}" с целью ${goalDescriptions[goal]}. Поставь оценки от 1 до 10, где 10 - максимально хорошо. ОТВЕТЬ ТОЛЬКО JSON ОБЪЕКТОМ без дополнительного текста.`
            }
        ];

        const response = await this.callAPI(messages, 'deepseek-chat');
        const result = this.parseDeepSeekJSON(response);
        apiCache.scoring[cacheKey] = result;
        return result;
    }

    // Шаг 4: Глубокий анализ сегмента
    static async getDeepAnalysis(audience, profession, goal, scoring) {
        const cacheKey = `${audience}_${profession}_${goal}_${JSON.stringify(scoring)}`;
        if (apiCache.deepAnalysis[cacheKey]) {
            return apiCache.deepAnalysis[cacheKey];
        }

        const goalDescriptions = {
            'sell-course': 'продать онлайн-курс',
            'find-clients': 'найти клиентов на личные консультации',
            'brand-awareness': 'повысить узнаваемость бренда',
            'sell-product': 'продать физический товар',
            'build-community': 'построить сообщество',
            'monetize-expertise': 'монетизировать экспертность'
        };

        const messages = [
            {
                role: 'system',
                content: 'Ты эксперт-маркетолог. Создай детальный анализ целевой аудитории. ВАЖНО: Верни ТОЛЬКО валидный JSON объект без дополнительного текста. Формат: {"demographics":"подробное описание демографии (возраст, пол, география, доход)","psychographics":"описание психологических характеристик и ценностей","pain_points":"основные боли и проблемы аудитории","triggers":"что мотивирует принимать решения","channels":"где искать эту аудиторию","messaging":"ключевые сообщения для коммуникации"}'
            },
            {
                role: 'user',
                content: `Создай детальный анализ сегмента "${audience}" для профессии "${profession}" с целью ${goalDescriptions[goal]}. ОТВЕТЬ ТОЛЬКО JSON ОБЪЕКТОМ без дополнительного текста.`
            }
        ];

        try {
            const response = await this.callAPI(messages, 'deepseek-chat');
            console.log('Deep analysis API response:', response);
            console.log('Response length:', response.length);
            console.log('Response type:', typeof response);
            
            const result = this.parseDeepSeekJSON(response);
            console.log('Parsed deep analysis result:', result);
            console.log('Parsed result type:', typeof result);
            console.log('Is parsed result object?', typeof result === 'object' && result !== null);
            
            // Проверяем, что результат не пустой и является объектом
            if (!result || typeof result !== 'object' || Object.keys(result).length === 0) {
                console.log('Invalid result from API (empty or not object), using fallback');
                throw new Error('Invalid API response');
            }
            
            // Если результат - массив, берем первый элемент
            let parsedResult = result;
            if (Array.isArray(parsedResult) && parsedResult.length > 0) {
                parsedResult = parsedResult[0];
            }
            
            // Проверяем, что есть хотя бы несколько полей
            const requiredFields = ['demographics', 'psychographics', 'pain_points', 'triggers', 'channels', 'messaging'];
            const hasSomeFields = requiredFields.some(field => parsedResult.hasOwnProperty(field));
            
            if (!hasSomeFields) {
                console.log('No required fields found, using fallback');
                throw new Error('Incomplete API response');
            }
            
            // Дополняем недостающие поля
            const fallbackValues = {
                demographics: `${audience}: возраст 25-45 лет, преимущественно женщины, города 100k+`,
                psychographics: `Ценят качество, ищут решения онлайн, активны в соцсетях`,
                pain_points: `Нехватка времени, сложность выбора, страх ошибиться`,
                triggers: `Социальные доказательства, экономия времени, гарантии результата`,
                channels: `Instagram, TikTok, YouTube, профессиональные форумы`,
                messaging: `"Экономьте время", "Проверенные решения", "Гарантированный результат"`
            };
            
            // Заполняем недостающие поля
            requiredFields.forEach(field => {
                if (!parsedResult.hasOwnProperty(field) || !parsedResult[field]) {
                    parsedResult[field] = fallbackValues[field];
                }
            });
            
            apiCache.deepAnalysis[cacheKey] = parsedResult;
            return parsedResult;
        } catch (error) {
            console.log('API error, using fallback for deep analysis:', error);
            const fallback = {
                demographics: `${audience}: возраст 25-45 лет, преимущественно женщины, города 100k+`,
                psychographics: `Ценят качество, ищут решения онлайн, активны в соцсетях`,
                pain_points: `Нехватка времени, сложность выбора, страх ошибиться`,
                triggers: `Социальные доказательства, экономия времени, гарантии результата`,
                channels: `Instagram, TikTok, YouTube, профессиональные форумы`,
                messaging: `"Экономьте время", "Проверенные решения", "Гарантированный результат"`,
                isFallback: true
            };
            console.log('Returning fallback for deep analysis:', fallback);
            apiCache.deepAnalysis[cacheKey] = fallback;
            return fallback;
        }
    }

    // Шаг 5: Разработка стратегии
    static async generateStrategy(bestSegment, profession, goal, analysis) {
        const cacheKey = `${bestSegment}_${profession}_${goal}`;
        if (apiCache.strategy[cacheKey]) {
            return apiCache.strategy[cacheKey];
        }

        const goalDescriptions = {
            'sell-course': 'продать онлайн-курс',
            'find-clients': 'найти клиентов на личные консультации',
            'brand-awareness': 'повысить узнаваемость бренда',
            'sell-product': 'продать физический товар',
            'build-community': 'построить сообщество',
            'monetize-expertise': 'монетизировать экспертность'
        };

        const messages = [
            {
                role: 'system',
                content: 'Ты маркетолог-стратег. Создай ПОЛНОЦЕННУЮ маркетинговую стратегию продвижения. ВАЖНО: Верни ТОЛЬКО валидный JSON объект без дополнительного текста. Формат: {"goal":"конкретная цель продвижения (например, 30 заявок за 3 месяца)","target":"кто именно ваша целевая аудитория (кратко и четко)","usp":"уникальное торговое предложение - чем отличаетесь от конкурентов","funnel":{"attraction":"каналы и форматы для привлечения внимания","warming":"каналы и форматы для удержания и прогрева","conversion":"как происходит конвертация в заявку"},"messages":"3-4 ключевых сообщения для регулярной трансляции","content":{"useful":"2 темы полезного контента","story":"2 темы историй/кейсов","engagement":"2 темы вовлекающего контента"},"metrics":"конкретные метрики успеха (подписчики, заявки, конверсия)"}'
            },
            {
                role: 'user',
                content: `Создай полноценную маркетинговую стратегию для ${profession} с целью "${goalDescriptions[goal]}". Целевая аудитория: ${bestSegment}. ОТВЕТЬ ТОЛЬКО JSON ОБЪЕКТОМ без дополнительного текста.`
            }
        ];

        try {
            const response = await this.callAPI(messages, 'deepseek-chat');
            console.log('Strategy API response:', response);
            console.log('Strategy response length:', response.length);
            console.log('Strategy response type:', typeof response);
            
            const result = this.parseDeepSeekJSON(response);
            console.log('Parsed strategy result:', result);
            console.log('Parsed strategy result type:', typeof result);
            console.log('Is parsed strategy result object?', typeof result === 'object' && result !== null);
            
            // Проверяем, что результат не пустой и является объектом
            if (!result || typeof result !== 'object' || Object.keys(result).length === 0) {
                console.log('Invalid result from API (empty or not object), using fallback');
                throw new Error('Invalid API response');
            }
            
            // Если результат - массив, берем первый элемент
            let parsedResult = result;
            if (Array.isArray(parsedResult) && parsedResult.length > 0) {
                parsedResult = parsedResult[0];
            }
            
            // Проверяем, что есть хотя бы несколько полей
            const requiredFields = ['goal', 'target', 'usp', 'funnel', 'messages', 'content', 'metrics'];
            const hasSomeFields = requiredFields.some(field => parsedResult.hasOwnProperty(field));
            
            if (!hasSomeFields) {
                console.log('No required fields found, using fallback');
                throw new Error('Incomplete API response');
            }
            
            // Дополняем недостающие поля
            const fallbackValues = {
                goal: `Получить 20 заявок от ${bestSegment} за 3 месяца`,
                target: `${bestSegment}, возраст 25-45 лет, ищет качественные решения`,
                usp: `Индивидуальный подход и гарантированный результат с проверенными методиками`,
                funnel: {
                    attraction: `Instagram, TikTok, профессиональные форумы - полезные посты и короткие видео`,
                    warming: `Telegram-канал, email-рассылка - углубленный контент и кейсы`,
                    conversion: `Бесплатная консультация → платная услуга через личные сообщения`
                },
                messages: `"Экономьте время", "Проверенные решения", "Гарантированный результат", "Индивидуальный подход"`,
                content: {
                    useful: `"5 главных ошибок в ${profession}", "Чек-лист для начинающих"`,
                    story: `"История клиента: от проблемы к результату", "Мой путь в профессии"`,
                    engagement: `"Опрос: какая у вас главная проблема?", "Голосование: что вас больше всего волнует?"`
                },
                metrics: `1000 подписчиков, 50 заявок, конверсия 5%`
            };
            
            // Заполняем недостающие поля
            requiredFields.forEach(field => {
                if (!parsedResult.hasOwnProperty(field) || !parsedResult[field]) {
                    if (field === 'funnel' && !parsedResult.funnel) {
                        parsedResult.funnel = fallbackValues.funnel;
                    } else if (field === 'content' && !parsedResult.content) {
                        parsedResult.content = fallbackValues.content;
                    } else {
                        parsedResult[field] = fallbackValues[field];
                    }
                }
            });
            
            apiCache.strategy[cacheKey] = parsedResult;
            return parsedResult;
        } catch (error) {
            console.log('API error, using fallback for strategy:', error);
            const fallback = {
                goal: `Получить 20 заявок от ${bestSegment} за 3 месяца`,
                target: `${bestSegment}, возраст 25-45 лет, ищет качественные решения`,
                usp: `Индивидуальный подход и гарантированный результат с проверенными методиками`,
                funnel: {
                    attraction: `Instagram, TikTok, профессиональные форумы - полезные посты и короткие видео`,
                    warming: `Telegram-канал, email-рассылка - углубленный контент и кейсы`,
                    conversion: `Бесплатная консультация → платная услуга через личные сообщения`
                },
                messages: `"Экономьте время", "Проверенные решения", "Гарантированный результат", "Индивидуальный подход"`,
                content: {
                    useful: `"5 главных ошибок в ${profession}", "Чек-лист для начинающих"`,
                    story: `"История клиента: от проблемы к результату", "Мой путь в профессии"`,
                    engagement: `"Опрос: какая у вас главная проблема?", "Голосование: что вас больше всего волнует?"`
                },
                metrics: `1000 подписчиков, 50 заявок, конверсия 5%`,
                isFallback: true
            };
            console.log('Returning fallback for strategy:', fallback);
            apiCache.strategy[cacheKey] = fallback;
            return fallback;
        }
    }
}

// Управление UI
// Автор: Байлов Илья Олегович (baylov.nsk@gmail.com)
class UI {
    static updateProgress(step) {
        const progressBar = document.getElementById('progress-bar');
        const progressText = document.getElementById('progress-text');
        const progressPercentage = document.getElementById('progress-percentage');
        
        const progress = (step / 5) * 100;
        const percentage = Math.round(progress);
        
        progressBar.style.width = `${progress}%`;
        progressText.textContent = `${step}/5`;
        progressPercentage.textContent = `${percentage}%`;
        
        // Добавляем анимацию
        progressBar.classList.add('animate-pulse');
        setTimeout(() => {
            progressBar.classList.remove('animate-pulse');
        }, 500);
    }

    static showStep(stepNumber) {
        document.querySelectorAll('.step-content').forEach(step => {
            step.classList.remove('active');
        });

        const currentStepElement = document.getElementById(`step-${stepNumber}`);
        if (currentStepElement) {
            currentStepElement.classList.add('active');
            currentStepElement.classList.add('animate-fade-in');
        }

        this.updateProgress(stepNumber);
    }

    static showLoading(show) {
        const spinner = document.getElementById('loading-spinner');
        if (show) {
            spinner.classList.remove('hidden');
        } else {
            spinner.classList.add('hidden');
        }
    }

    static initProfessionDropdown() {
        const dropdown = document.getElementById('profession-dropdown');
        
        // Закрыть при клике вне элемента
        document.addEventListener('click', (e) => {
            if (!dropdown.contains(e.target) && !document.getElementById('profession-input').contains(e.target)) {
                dropdown.classList.add('hidden');
            }
        });
    }
    


    static showProfessionSuggestions(searchTerm) {
        if (!searchTerm || searchTerm.length < 2) {
            document.getElementById('profession-dropdown').classList.add('hidden');
            return;
        }

        const filteredProfessions = PROFESSIONS_DB.filter(profession => 
            profession.toLowerCase().includes(searchTerm.toLowerCase())
        ).slice(0, 3); // Только 3 наиболее подходящих

        if (filteredProfessions.length === 0) {
            document.getElementById('profession-dropdown').classList.add('hidden');
            return;
        }

        const professionList = document.getElementById('profession-list');
        professionList.innerHTML = '';
        
        filteredProfessions.forEach(profession => {
            const item = document.createElement('div');
            item.className = 'px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm';
            item.textContent = profession;
            item.onclick = () => {
                document.getElementById('profession-input').value = profession;
                appState.profession = profession;
                document.getElementById('profession-dropdown').classList.add('hidden');
                UI.checkStep1Complete();
            };
            professionList.appendChild(item);
        });

        document.getElementById('profession-dropdown').classList.remove('hidden');
    }

    static checkStep1Complete() {
        const profession = document.getElementById('profession-input').value.trim();
        const goal = document.getElementById('goal-select').value;
        const button = document.getElementById('next-step-1');
        
        button.disabled = !profession || !goal;
        
        // Обновляем состояние приложения
        if (profession) {
            appState.profession = profession;
        }
        if (goal) {
            appState.goal = goal;
        }
        
        // Автоматически сохраняем состояние
        DataManager.saveState();
    }

    static createAudienceHypothesis(audience, reasoning, potential, index) {
        const div = document.createElement('div');
        div.className = 'flex items-start p-4 border rounded-lg transition-colors duration-200 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700';
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = `audience-${index}`;
        checkbox.className = 'h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-gray-600 rounded mt-1';
        checkbox.onchange = () => EventHandlers.updateSelectedAudiences();
        
        const content = document.createElement('div');
        content.className = 'ml-3 flex-1';
        
        const header = document.createElement('div');
        header.className = 'flex items-center justify-between mb-2';
        
        const title = document.createElement('h3');
        title.className = 'text-lg font-medium text-gray-900 dark:text-white';
        title.textContent = audience;
        
        const badge = document.createElement('span');
        badge.className = `px-2 py-1 text-xs font-medium rounded-full ${
            potential === 'высокий' ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' :
            potential === 'средний' ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300' :
            'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300'
        }`;
        badge.textContent = potential;
        
        header.appendChild(title);
        header.appendChild(badge);
        
        const reasoningText = document.createElement('p');
        reasoningText.className = 'text-sm text-gray-600 dark:text-gray-400 leading-relaxed';
        reasoningText.textContent = reasoning;
        
        content.appendChild(header);
        content.appendChild(reasoningText);
        
        div.appendChild(checkbox);
        div.appendChild(content);
        return div;
    }

    static createScoringForm(audience, scores) {
        const div = document.createElement('div');
        div.className = 'bg-gray-50 dark:bg-gray-700 rounded-lg p-6';
        div.setAttribute('data-audience', audience);
        
        // Автоматически устанавливаем оценки
        if (scores.pain_score && scores.payment_score && scores.competition_score) {
            EventHandlers.updateScoring(audience, 'pain', scores.pain_score);
            EventHandlers.updateScoring(audience, 'payment', scores.payment_score);
            EventHandlers.updateScoring(audience, 'competition', scores.competition_score);
        }
        
        div.innerHTML = `
            <div class="flex items-center justify-between mb-4">
                <h3 class="text-lg font-medium text-gray-900 dark:text-white">${audience}</h3>
                <button class="edit-scoring-btn p-2 text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 transition-colors duration-200" 
                        onclick="UI.toggleScoringEdit('${audience}')" 
                        title="Редактировать оценки">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
                    </svg>
                </button>
            </div>
            
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Сила боли: 
                        <span class="text-blue-600 dark:text-blue-400 font-semibold pain-score">${scores.pain_score || '-'}/10</span>
                    </label>
                    <div class="w-full bg-gray-200 dark:bg-gray-600 rounded-full h-2 mb-2">
                        <div class="bg-red-500 h-2 rounded-full transition-all duration-300 pain-bar" style="width: ${(scores.pain_score || 0) * 10}%"></div>
                    </div>
                    <p class="text-xs text-gray-600 dark:text-gray-400 mt-1 pain-reason">${scores.pain_reason || 'Оценка загружается...'}</p>
                    <div class="pain-edit hidden mt-2">
                        <input type="range" min="1" max="10" value="${scores.pain_score || 5}" 
                               class="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                               onchange="UI.updateScoringValue('${audience}', 'pain', this.value)">
                        <div class="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
                            <span>1</span>
                            <span>10</span>
                        </div>
                    </div>
                </div>
                
                <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Платёжеспособность: 
                        <span class="text-blue-600 dark:text-blue-400 font-semibold payment-score">${scores.payment_score || '-'}/10</span>
                    </label>
                    <div class="w-full bg-gray-200 dark:bg-gray-600 rounded-full h-2 mb-2">
                        <div class="bg-green-500 h-2 rounded-full transition-all duration-300 payment-bar" style="width: ${(scores.payment_score || 0) * 10}%"></div>
                    </div>
                    <p class="text-xs text-gray-600 dark:text-gray-400 mt-1 payment-reason">${scores.payment_reason || 'Оценка загружается...'}</p>
                    <div class="payment-edit hidden mt-2">
                        <input type="range" min="1" max="10" value="${scores.payment_score || 5}" 
                               class="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                               onchange="UI.updateScoringValue('${audience}', 'payment', this.value)">
                        <div class="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
                            <span>1</span>
                            <span>10</span>
                        </div>
                    </div>
                </div>
                
                <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Конкуренция: 
                        <span class="text-blue-600 dark:text-blue-400 font-semibold competition-score">${scores.competition_score || '-'}/10</span>
                    </label>
                    <div class="w-full bg-gray-200 dark:bg-gray-600 rounded-full h-2 mb-2">
                        <div class="bg-orange-500 h-2 rounded-full transition-all duration-300 competition-bar" style="width: ${(scores.competition_score || 0) * 10}%"></div>
                    </div>
                    <p class="text-xs text-gray-600 dark:text-gray-400 mt-1 competition-reason">${scores.competition_reason || 'Оценка загружается...'}</p>
                    <div class="competition-edit hidden mt-2">
                        <input type="range" min="1" max="10" value="${scores.competition_score || 5}" 
                               class="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                               onchange="UI.updateScoringValue('${audience}', 'competition', this.value)">
                        <div class="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
                            <span>1</span>
                            <span>10</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        return div;
    }

    static toggleScoringEdit(audience) {
        const container = document.querySelector(`[data-audience="${audience}"]`);
        if (!container) return;

        const editButtons = container.querySelectorAll('.pain-edit, .payment-edit, .competition-edit');
        const isEditing = !editButtons[0].classList.contains('hidden');

        editButtons.forEach(editDiv => {
            if (isEditing) {
                editDiv.classList.add('hidden');
            } else {
                editDiv.classList.remove('hidden');
            }
        });

        const editBtn = container.querySelector('.edit-scoring-btn');
        if (editBtn) {
            if (isEditing) {
                editBtn.innerHTML = `
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
                    </svg>
                `;
                editBtn.title = 'Редактировать оценки';
            } else {
                editBtn.innerHTML = `
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
                    </svg>
                `;
                editBtn.title = 'Завершить редактирование';
            }
        }
    }

    static updateScoringValue(audience, criterion, value) {
        const container = document.querySelector(`[data-audience="${audience}"]`);
        if (!container) return;

        // Обновляем значение в appState
        EventHandlers.updateScoring(audience, criterion, parseInt(value));

        // Обновляем отображение
        const scoreElement = container.querySelector(`.${criterion}-score`);
        const barElement = container.querySelector(`.${criterion}-bar`);
        
        if (scoreElement) {
            scoreElement.textContent = `${value}/10`;
        }
        
        if (barElement) {
            barElement.style.width = `${value * 10}%`;
        }

        // Пересчитываем общий скор
        EventHandlers.checkStep3Complete();
    }

    static formatAnalysisField(field) {
        if (!field) return 'Не указано';
        
        if (typeof field === 'string') {
            return field;
        }
        
        if (typeof field === 'object') {
            if (Array.isArray(field)) {
                return field.join(', ');
            }
            
            // Словарь для перевода английских ключей на русские
            const keyTranslations = {
                'age': 'Возраст',
                'gender': 'Пол',
                'location': 'Местоположение',
                'income': 'Доход',
                'education': 'Образование',
                'occupation': 'Профессия',
                'values': 'Ценности',
                'lifestyle': 'Образ жизни',
                'interests': 'Интересы',
                'personality': 'Личность',
                'main_issues': 'Основные проблемы',
                'pain_points': 'Боли',
                'frustrations': 'Разочарования',
                'challenges': 'Вызовы',
                'triggers': 'Триггеры',
                'motivations': 'Мотивации',
                'decision_factors': 'Факторы решений',
                'channels': 'Каналы',
                'platforms': 'Платформы',
                'messaging': 'Сообщения',
                'tone': 'Тон',
                'content_type': 'Тип контента',
                'demographics': 'Демография',
                'psychographics': 'Психография',
                'behavior': 'Поведение',
                'preferences': 'Предпочтения',
                'goals': 'Цели',
                'aspirations': 'Стремления',
                'fears': 'Страхи',
                'objections': 'Возражения',
                'benefits': 'Преимущества',
                'solutions': 'Решения',
                'features': 'Особенности',
                'advantages': 'Плюсы',
                'disadvantages': 'Минусы',
                'opportunities': 'Возможности',
                'threats': 'Угрозы',
                'strengths': 'Сильные стороны',
                'weaknesses': 'Слабые стороны',
                'main': 'Основные',
                'emotional': 'Эмоциональные',
                'online': 'Онлайн',
                'key_messages': 'Ключевые сообщения',
                'social_media': 'Социальные сети',
                'professional_networks': 'Профессиональные сети',
                'content_marketing': 'Контент-маркетинг',
                'email_marketing': 'Email-маркетинг',
                'influencer_marketing': 'Маркетинг влияния',
                'search_ads': 'Поисковая реклама',
                'display_ads': 'Медийная реклама',
                'video_content': 'Видеоконтент',
                'blog_posts': 'Блог-посты',
                'case_studies': 'Кейсы',
                'webinars': 'Вебинары',
                'podcasts': 'Подкасты',
                'infographics': 'Инфографика',
                'e_books': 'Электронные книги',
                'white_papers': 'Белые книги',
                'newsletters': 'Рассылки',
                'community_management': 'Управление сообществом',
                'customer_support': 'Поддержка клиентов',
                'loyalty_programs': 'Программы лояльности',
                'referral_programs': 'Реферальные программы',
                'partnerships': 'Партнерства',
                'affiliate_marketing': 'Партнерский маркетинг',
                'retargeting': 'Ретаргетинг',
                'remarketing': 'Ре-маркетинг',
                'lead_magnets': 'Лид-магниты',
                'landing_pages': 'Лендинги',
                'sales_funnels': 'Воронки продаж',
                'conversion_optimization': 'Оптимизация конверсии',
                'a_b_testing': 'A/B тестирование',
                'user_experience': 'Пользовательский опыт',
                'mobile_optimization': 'Мобильная оптимизация',
                'seo': 'SEO',
                'ppc': 'PPC',
                'cpc': 'CPC',
                'cpm': 'CPM',
                'roi': 'ROI',
                'ctr': 'CTR',
                'conversion_rate': 'Конверсия',
                'bounce_rate': 'Показатель отказов',
                'engagement_rate': 'Вовлеченность',
                'reach': 'Охват',
                'impressions': 'Показы',
                'clicks': 'Клики',
                'leads': 'Лиды',
                'sales': 'Продажи',
                'revenue': 'Доход',
                'cost_per_lead': 'Стоимость лида',
                'customer_acquisition_cost': 'Стоимость привлечения клиента',
                'lifetime_value': 'Пожизненная ценность клиента',
                'churn_rate': 'Отток клиентов',
                'retention_rate': 'Удержание клиентов',
                'satisfaction_score': 'Оценка удовлетворенности',
                'net_promoter_score': 'NPS',
                'brand_awareness': 'Узнаваемость бренда',
                'brand_perception': 'Восприятие бренда',
                'market_share': 'Доля рынка',
                'competitive_analysis': 'Анализ конкурентов',
                'swot_analysis': 'SWOT-анализ',
                'pest_analysis': 'PEST-анализ',
                'target_market': 'Целевой рынок',
                'market_segmentation': 'Сегментация рынка',
                'positioning': 'Позиционирование',
                'value_proposition': 'Ценностное предложение',
                'unique_selling_point': 'УТП',
                'competitive_advantage': 'Конкурентное преимущество',
                'differentiation': 'Дифференциация',
                'brand_identity': 'Идентичность бренда',
                'brand_voice': 'Голос бренда',
                'brand_guidelines': 'Гайдлайны бренда',
                'marketing_strategy': 'Маркетинговая стратегия',
                'communication_strategy': 'Коммуникационная стратегия',
                'content_strategy': 'Контент-стратегия',
                'social_media_strategy': 'Стратегия в соцсетях',
                'digital_marketing': 'Цифровой маркетинг',
                'traditional_marketing': 'Традиционный маркетинг',
                'guerrilla_marketing': 'Герилья-маркетинг',
                'viral_marketing': 'Вирусный маркетинг',
                'word_of_mouth': 'Сарафанное радио',
                'influencer_outreach': 'Работа с инфлюенсерами',
                'pr_activities': 'PR-активности',
                'event_marketing': 'Ивент-маркетинг',
                'sponsorship': 'Спонсорство',
                'product_launch': 'Запуск продукта',
                'market_research': 'Исследование рынка',
                'customer_research': 'Исследование клиентов',
                'user_research': 'Исследование пользователей',
                'analytics': 'Аналитика',
                'reporting': 'Отчетность',
                'kpis': 'KPI',
                'metrics': 'Метрики',
                'dashboard': 'Дашборд',
                'tracking': 'Отслеживание',
                'monitoring': 'Мониторинг',
                'optimization': 'Оптимизация',
                'testing': 'Тестирование',
                'experimentation': 'Экспериментирование',
                'iteration': 'Итерация',
                'improvement': 'Улучшение',
                'growth': 'Рост',
                'scaling': 'Масштабирование',
                'expansion': 'Расширение',
                'diversification': 'Диверсификация',
                'innovation': 'Инновации',
                'disruption': 'Дисрапция',
                'transformation': 'Трансформация',
                'digital_transformation': 'Цифровая трансформация',
                'automation': 'Автоматизация',
                'personalization': 'Персонализация',
                'customization': 'Кастомизация',
                'localization': 'Локализация',
                'globalization': 'Глобализация',
                'sustainability': 'Устойчивость',
                'corporate_social_responsibility': 'КСО',
                'ethical_marketing': 'Этичный маркетинг',
                'green_marketing': 'Зеленый маркетинг',
                'cause_marketing': 'Социальный маркетинг',
                'non_profit_marketing': 'Некоммерческий маркетинг',
                'b2b_marketing': 'B2B маркетинг',
                'b2c_marketing': 'B2C маркетинг',
                'b2g_marketing': 'B2G маркетинг',
                'd2c_marketing': 'D2C маркетинг',
                'ecommerce_marketing': 'E-commerce маркетинг',
                'mobile_marketing': 'Мобильный маркетинг',
                'location_based_marketing': 'Локационный маркетинг',
                'proximity_marketing': 'Проксимити-маркетинг',
                'beacon_marketing': 'Бикон-маркетинг',
                'qr_code_marketing': 'QR-код маркетинг',
                'ar_marketing': 'AR маркетинг',
                'vr_marketing': 'VR маркетинг',
                'ai_marketing': 'AI маркетинг',
                'machine_learning': 'Машинное обучение',
                'predictive_analytics': 'Предиктивная аналитика',
                'big_data': 'Большие данные',
                'data_driven_marketing': 'Data-driven маркетинг',
                'attribution_modeling': 'Атрибуционное моделирование',
                'multi_touch_attribution': 'Мультитач атрибуция',
                'customer_journey': 'Путь клиента',
                'customer_experience': 'Опыт клиента',
                'omnichannel': 'Омниканальность',
                'cross_channel': 'Кросс-канальность',
                'integrated_marketing': 'Интегрированный маркетинг',
                'holistic_marketing': 'Холистический маркетинг',
                'relationship_marketing': 'Маркетинг отношений',
                'permission_marketing': 'Permission маркетинг',
                'inbound_marketing': 'Inbound маркетинг',
                'outbound_marketing': 'Outbound маркетинг',
                'account_based_marketing': 'Account-based маркетинг',
                'lead_scoring': 'Скоринг лидов',
                'lead_nurturing': 'Воспитание лидов',
                'lead_qualification': 'Квалификация лидов',
                'sales_qualification': 'Квалификация продаж',
                'marketing_qualification': 'Квалификация маркетинга',
                'sales_enablement': 'Sales enablement',
                'marketing_automation': 'Маркетинговая автоматизация',
                'crm': 'CRM',
                'cms': 'CMS',
                'email_automation': 'Email автоматизация',
                'workflow_automation': 'Автоматизация рабочих процессов',
                'lead_magnet': 'Лид-магнит',
                'lead_capture': 'Захват лидов',
                'lead_conversion': 'Конверсия лидов',
                'lead_management': 'Управление лидами',
                'lead_tracking': 'Отслеживание лидов',
                'lead_analytics': 'Аналитика лидов',
                'lead_optimization': 'Оптимизация лидов',
                'lead_generation': 'Генерация лидов',
                'lead_acquisition': 'Привлечение лидов',
                'lead_development': 'Развитие лидов',
                'lead_closing': 'Закрытие лидов',
                'lead_retention': 'Удержание лидов',
                'lead_reactivation': 'Реактивация лидов',
                'lead_scoring_model': 'Модель скоринга лидов',
                'lead_scoring_criteria': 'Критерии скоринга лидов',
                'lead_scoring_algorithm': 'Алгоритм скоринга лидов',
                'lead_scoring_system': 'Система скоринга лидов',
                'lead_scoring_tool': 'Инструмент скоринга лидов',
                'lead_scoring_software': 'ПО для скоринга лидов',
                'lead_scoring_platform': 'Платформа скоринга лидов',
                'lead_scoring_service': 'Сервис скоринга лидов',
                'lead_scoring_agency': 'Агентство скоринга лидов',
                'lead_scoring_consultant': 'Консультант по скорингу лидов',
                'lead_scoring_expert': 'Эксперт по скорингу лидов',
                'lead_scoring_specialist': 'Специалист по скорингу лидов',
                'lead_scoring_manager': 'Менеджер по скорингу лидов',
                'lead_scoring_director': 'Директор по скорингу лидов',
                'lead_scoring_vp': 'Вице-президент по скорингу лидов',
                'lead_scoring_ceo': 'CEO по скорингу лидов',
                'lead_scoring_cto': 'CTO по скорингу лидов',
                'lead_scoring_cfo': 'CFO по скорингу лидов',
                'lead_scoring_coo': 'COO по скорингу лидов',
                'lead_scoring_cmo': 'CMO по скорингу лидов',
                'lead_scoring_cso': 'CSO по скорингу лидов',
                'lead_scoring_chro': 'CHRO по скорингу лидов',
                'lead_scoring_clo': 'CLO по скорингу лидов',
                'lead_scoring_cio': 'CIO по скорингу лидов',
                'lead_scoring_cdo': 'CDO по скорингу лидов',
                'lead_scoring_cpo': 'CPO по скорингу лидов',
                'lead_scoring_cto': 'CTO по скорингу лидов',
                'lead_scoring_cfo': 'CFO по скорингу лидов',
                'lead_scoring_coo': 'COO по скорингу лидов',
                'lead_scoring_cmo': 'CMO по скорингу лидов',
                'lead_scoring_cso': 'CSO по скорингу лидов',
                'lead_scoring_chro': 'CHRO по скорингу лидов',
                'lead_scoring_clo': 'CLO по скорингу лидов',
                'lead_scoring_cio': 'CIO по скорингу лидов',
                'lead_scoring_cdo': 'CDO по скорингу лидов',
                'lead_scoring_cpo': 'CPO по скорингу лидов'
            };
            
            // Форматируем объект в читаемый вид
            const parts = [];
            for (const [key, value] of Object.entries(field)) {
                if (value && typeof value === 'string') {
                    const translatedKey = keyTranslations[key] || key;
                    parts.push(`${translatedKey}: ${value}`);
                } else if (value && Array.isArray(value)) {
                    const translatedKey = keyTranslations[key] || key;
                    parts.push(`${translatedKey}: ${value.join(', ')}`);
                }
            }
            return parts.join('; ');
        }
        
        return String(field);
    }

    static createDeepAnalysisCard(audience, analysis) {
        const div = document.createElement('div');
        div.className = 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6';
        
        // Добавляем уведомление о fallback-данных
        if (analysis.isFallback) {
            div.innerHTML = `
                <div class="bg-yellow-50 dark:bg-yellow-900/30 border border-yellow-200 dark:border-yellow-700 rounded-lg p-4 mb-6">
                    <div class="flex items-center">
                        <div class="flex-shrink-0">
                            <svg class="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                            </svg>
                        </div>
                        <div class="ml-3">
                            <h3 class="text-sm font-medium text-yellow-800 dark:text-yellow-300">
                                AI не смог получить точные данные
                            </h3>
                            <div class="mt-2 text-sm text-yellow-700 dark:text-yellow-400">
                                <p>Используется шаблонный анализ. Рекомендуем проверить подключение к интернету и попробовать снова.</p>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }
        
        div.innerHTML += `
            <h3 class="text-xl font-semibold text-gray-900 dark:text-white mb-4">${audience}</h3>
            
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <h4 class="text-sm font-medium text-gray-900 dark:text-white mb-2">👥 Демография</h4>
                    <p class="text-sm text-gray-600 dark:text-gray-400">${this.formatAnalysisField(analysis.demographics)}</p>
                </div>
                
                <div>
                    <h4 class="text-sm font-medium text-gray-900 dark:text-white mb-2">🧠 Психография</h4>
                    <p class="text-sm text-gray-600 dark:text-gray-400">${this.formatAnalysisField(analysis.psychographics)}</p>
                </div>
                
                <div>
                    <h4 class="text-sm font-medium text-gray-900 dark:text-white mb-2">💔 Боли и проблемы</h4>
                    <p class="text-sm text-gray-600 dark:text-gray-400">${this.formatAnalysisField(analysis.pain_points)}</p>
                </div>
                
                <div>
                    <h4 class="text-sm font-medium text-gray-900 dark:text-white mb-2">🎯 Триггеры решений</h4>
                    <p class="text-sm text-gray-600 dark:text-gray-400">${this.formatAnalysisField(analysis.triggers)}</p>
                </div>
                
                <div>
                    <h4 class="text-sm font-medium text-gray-900 dark:text-white mb-2">📱 Каналы доступа</h4>
                    <p class="text-sm text-gray-600 dark:text-gray-400">${this.formatAnalysisField(analysis.channels)}</p>
                </div>
                
                <div>
                    <h4 class="text-sm font-medium text-gray-900 dark:text-white mb-2">💬 Ключевые сообщения</h4>
                    <p class="text-sm text-gray-600 dark:text-gray-400">${this.formatAnalysisField(analysis.messaging)}</p>
                </div>
            </div>
        `;
        
        return div;
    }

    static updateCurrentParams(step = 4) {
        const goalDescriptions = {
            'sell-course': 'Продать онлайн-курс',
            'find-clients': 'Найти клиентов',
            'find-consulting-clients': 'Найти клиентов на личные консультации',
            'brand-awareness': 'Повысить узнаваемость бренда',
            'sell-product': 'Продать физический товар',
            'build-community': 'Построить сообщество',
            'monetize-expertise': 'Монетизировать экспертность',
            'increase-sales': 'Увеличить продажи услуг',
            'expand-business': 'Расширить бизнес',
            'create-content': 'Создать качественный контент'
        };

        const profession = appState.profession || '-';
        const goal = goalDescriptions[appState.goal] || '-';
        
        if (step === 4) {
            const bestSegment = appState.topSegments.length > 0 ? appState.topSegments[0].audience : '-';
            
            document.getElementById('param-profession').textContent = profession;
            document.getElementById('param-goal').textContent = goal;
            document.getElementById('param-best-segment').textContent = bestSegment;
        } else if (step === 5) {
            const targetAudience = appState.topSegments.length > 0 ? appState.topSegments[0].audience : '-';
            
            document.getElementById('param-profession-step5').textContent = profession;
            document.getElementById('param-goal-step5').textContent = goal;
            document.getElementById('param-target-audience-step5').textContent = targetAudience;
        }
    }

    static formatStrategyField(field) {
        if (!field) return 'Не указано';
        
        if (typeof field === 'string') {
            return field;
        }
        
        if (Array.isArray(field)) {
            return field.join(', ');
        }
        
        if (typeof field === 'object') {
            // Словарь для перевода английских ключей на русские (для стратегии)
            const keyTranslations = {
                'target': 'Целевая аудитория',
                'pain': 'Боль',
                'solution': 'Решение',
                'value_proposition': 'УТП',
                'channels': 'Каналы',
                'messages': 'Сообщения',
                'content': 'Контент',
                'funnel': 'Воронка',
                'touchpoints': 'Точки контакта',
                'timeline': 'Временные рамки',
                'budget': 'Бюджет',
                'metrics': 'Метрики',
                'kpis': 'KPI',
                'prompt': 'Промт',
                'strategy': 'Стратегия',
                'approach': 'Подход',
                'tactics': 'Тактики',
                'tools': 'Инструменты',
                'resources': 'Ресурсы',
                'risks': 'Риски',
                'success_criteria': 'Критерии успеха'
            };
            
            const parts = [];
            for (const [key, value] of Object.entries(field)) {
                if (value && typeof value === 'string') {
                    const translatedKey = keyTranslations[key] || key;
                    parts.push(`${translatedKey}: ${value}`);
                } else if (value && Array.isArray(value)) {
                    const translatedKey = keyTranslations[key] || key;
                    parts.push(`${translatedKey}: ${value.join(', ')}`);
                }
            }
            return parts.join('; ');
        }
        
        return String(field);
    }

    static createStrategyCard(strategy) {
        const div = document.createElement('div');
        div.className = 'space-y-6';
        
        // Добавляем уведомление о fallback-данных
        if (strategy.isFallback) {
            div.innerHTML = `
                <div class="bg-yellow-50 dark:bg-yellow-900/30 border border-yellow-200 dark:border-yellow-700 rounded-lg p-4 mb-6">
                    <div class="flex items-center">
                        <div class="flex-shrink-0">
                            <svg class="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                                <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
                            </svg>
                        </div>
                        <div class="ml-3">
                            <h3 class="text-sm font-medium text-yellow-800 dark:text-yellow-300">
                                AI не смог получить точные данные
                            </h3>
                            <div class="mt-2 text-sm text-yellow-700 dark:text-yellow-400">
                                <p>Используется шаблонная стратегия. Рекомендуем проверить подключение к интернету и попробовать снова.</p>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }
        
        div.innerHTML += `
            <!-- Цель продвижения -->
            <div class="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/30 dark:to-indigo-900/30 rounded-lg p-6 border border-blue-200 dark:border-blue-700">
                <h3 class="text-xl font-bold text-blue-900 dark:text-blue-300 mb-3">🎯 Цель продвижения</h3>
                <p class="text-base text-gray-700 dark:text-gray-300">${this.formatStrategyField(strategy.goal)}</p>
            </div>
            
            <!-- Целевая аудитория -->
            <div class="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/30 dark:to-emerald-900/30 rounded-lg p-6 border border-green-200 dark:border-green-700">
                <h3 class="text-xl font-bold text-green-900 dark:text-green-300 mb-3">👥 Целевая аудитория</h3>
                <p class="text-base text-gray-700 dark:text-gray-300">${this.formatStrategyField(strategy.target)}</p>
            </div>
            
            <!-- УТП -->
            <div class="bg-gradient-to-r from-purple-50 to-violet-50 dark:from-purple-900/30 dark:to-violet-900/30 rounded-lg p-6 border border-purple-200 dark:border-purple-700">
                <h3 class="text-xl font-bold text-purple-900 dark:text-purple-300 mb-3">💡 УТП (Уникальное торговое предложение)</h3>
                <p class="text-base text-gray-700 dark:text-gray-300">${this.formatStrategyField(strategy.usp)}</p>
            </div>
            
            <!-- Воронка продвижения -->
            <div class="bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-900/30 dark:to-amber-900/30 rounded-lg p-6 border border-orange-200 dark:border-orange-700">
                <h3 class="text-xl font-bold text-orange-900 dark:text-orange-300 mb-4">📊 Этапы воронки продвижения</h3>
                <div class="space-y-4">
                    <div>
                        <h4 class="text-lg font-semibold text-orange-800 dark:text-orange-300 mb-2">🔥 Привлечение внимания</h4>
                        <p class="text-base text-gray-700 dark:text-gray-300">${this.formatStrategyField(strategy.funnel?.attraction)}</p>
                    </div>
                    <div>
                        <h4 class="text-lg font-semibold text-orange-800 dark:text-orange-300 mb-2">🤝 Удержание и прогрев</h4>
                        <p class="text-base text-gray-700 dark:text-gray-300">${this.formatStrategyField(strategy.funnel?.warming)}</p>
                    </div>
                    <div>
                        <h4 class="text-lg font-semibold text-orange-800 dark:text-orange-300 mb-2">💰 Конвертация в заявку</h4>
                        <p class="text-base text-gray-700 dark:text-gray-300">${this.formatStrategyField(strategy.funnel?.conversion)}</p>
                    </div>
                </div>
            </div>
            
            <!-- Ключевые сообщения -->
            <div class="bg-gradient-to-r from-red-50 to-pink-50 dark:from-red-900/30 dark:to-pink-900/30 rounded-lg p-6 border border-red-200 dark:border-red-700">
                <h3 class="text-xl font-bold text-red-900 dark:text-red-300 mb-3">💬 Ключевые сообщения</h3>
                <p class="text-base text-gray-700 dark:text-gray-300">${this.formatStrategyField(strategy.messages)}</p>
            </div>
            
            <!-- Примеры тем контента -->
            <div class="bg-gradient-to-r from-teal-50 to-cyan-50 dark:from-teal-900/30 dark:to-cyan-900/30 rounded-lg p-6 border border-teal-200 dark:border-teal-700">
                <h3 class="text-xl font-bold text-teal-900 dark:text-teal-300 mb-4">📝 Примеры тем контента</h3>
                <div class="grid md:grid-cols-3 gap-4">
                    <div>
                        <h4 class="text-lg font-semibold text-teal-800 dark:text-teal-300 mb-2">📚 Полезный контент</h4>
                        <p class="text-base text-gray-700 dark:text-gray-300">${strategy.content?.useful || 'Не указано'}</p>
                    </div>
                    <div>
                        <h4 class="text-lg font-semibold text-teal-800 dark:text-teal-300 mb-2">📖 Истории/кейсы</h4>
                        <p class="text-base text-gray-700 dark:text-gray-300">${strategy.content?.story || 'Не указано'}</p>
                    </div>
                    <div>
                        <h4 class="text-lg font-semibold text-teal-800 dark:text-teal-300 mb-2">🎯 Вовлекающий контент</h4>
                        <p class="text-base text-gray-700 dark:text-gray-300">${strategy.content?.engagement || 'Не указано'}</p>
                    </div>
                </div>
            </div>
            
            <!-- Метрики успеха -->
            <div class="bg-gradient-to-r from-gray-50 to-slate-50 dark:from-gray-800 dark:to-slate-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
                <h3 class="text-xl font-bold text-gray-900 dark:text-white mb-3">📈 Метрики успеха</h3>
                <p class="text-base text-gray-700 dark:text-gray-300">${this.formatStrategyField(strategy.metrics) || 'Не указано'}</p>
            </div>
        `;
        
        return div;
    }
}

// Обработчики событий
// Автор: Байлов Илья Олегович (baylov.nsk@gmail.com)
class EventHandlers {
    static init() {
        // Инициализируем тему
        ThemeManager.init();
        
        // Загружаем сохраненное состояние
        if (DataManager.loadState()) {
            console.log('Loaded saved state:', appState);
            // Восстанавливаем UI
            if (appState.profession) {
                document.getElementById('profession-input').value = appState.profession;
            }
            if (appState.goal) {
                document.getElementById('goal-select').value = appState.goal;
            }
            // Показываем последний активный шаг
            if (appState.currentStep > 1) {
                this.goToStep(appState.currentStep);
            }
        }
        
        // Инициализация выпадающего списка профессий
        UI.initProfessionDropdown();
        
        // Шаг 1: Ввод профессии и цели
        const professionInput = document.getElementById('profession-input');
        const goalSelect = document.getElementById('goal-select');

        let searchTimeout;
        professionInput.addEventListener('input', (e) => {
            const value = e.target.value.trim();
            appState.profession = value;
            
            // Очищаем предыдущий таймер
            clearTimeout(searchTimeout);
            
            // Задержка для автопоиска
            searchTimeout = setTimeout(() => {
                UI.showProfessionSuggestions(value);
            }, 300);
            
            UI.checkStep1Complete();
        });

        goalSelect.addEventListener('change', () => {
            UI.checkStep1Complete();
        });

        // Кнопки навигации
        document.getElementById('next-step-1').addEventListener('click', () => this.goToStep(2));
        document.getElementById('next-step-2').addEventListener('click', () => this.goToStep(3));
        document.getElementById('next-step-3').addEventListener('click', () => this.goToStep(4));
        document.getElementById('next-step-4').addEventListener('click', () => this.goToStep(5));

        // Кнопки "Назад"
        document.getElementById('back-step-2').addEventListener('click', () => this.goToStep(1));
        document.getElementById('back-step-3').addEventListener('click', () => this.goToStep(2));
        document.getElementById('back-step-4').addEventListener('click', () => this.goToStep(3));
        document.getElementById('back-step-5').addEventListener('click', () => this.goToStep(4));

        // Кнопка "Начать заново"
        document.getElementById('restart').addEventListener('click', () => this.restart());
        




        // Добавляем обработчик для очистки кэша (для отладки)
        window.clearAPICache = () => {
            apiCache = {
                targetAudiences: {},
                scoring: {},
                deepAnalysis: {},
                strategy: {}
            };
            console.log('API cache cleared');
        };

        // Функция для принудительного перезапуска с очисткой кэша
        window.forceRestart = () => {
            clearAPICache();
            this.restart();
            console.log('Forced restart completed');
        };
    }

    static async goToStep(step) {
        appState.currentStep = step;
        UI.showStep(step);
        
        // Сохраняем состояние при переходе между шагами
        DataManager.saveState();

        switch (step) {
            case 2:
                await this.loadTargetAudiences();
                break;
            case 3:
                await this.loadScoring();
                break;
            case 4:
                await this.loadDeepAnalysis();
                break;
            case 5:
                await this.loadStrategy();
                break;
        }
    }

    static async loadTargetAudiences() {
        try {
            UI.showLoading(true);
            const audiences = await DeepSeekAPI.getTargetAudiencesWithReasoning(appState.profession, appState.goal);
            appState.targetAudiences = audiences;
            this.renderTargetAudiences();
        } catch (error) {
            console.error('Error loading target audiences:', error);
        } finally {
            UI.showLoading(false);
        }
    }

    static renderTargetAudiences() {
        const container = document.getElementById('target-audience-options');
        container.innerHTML = '';

        if (!Array.isArray(appState.targetAudiences)) {
            console.error('targetAudiences is not an array:', appState.targetAudiences);
            return;
        }

        appState.targetAudiences.forEach((audience, index) => {
            if (audience && audience.audience) {
                const option = UI.createAudienceHypothesis(
                    audience.audience, 
                    audience.reasoning, 
                    audience.potential, 
                    index
                );
                container.appendChild(option);
            } else {
                console.error('Invalid audience object at index', index, audience);
            }
        });
    }

    static updateSelectedAudiences() {
        if (!Array.isArray(appState.targetAudiences)) {
            console.error('targetAudiences is not an array in updateSelectedAudiences');
            return;
        }
        
        const selectedAudiences = appState.targetAudiences.filter((_, index) => {
            const checkbox = document.getElementById(`audience-${index}`);
            return checkbox && checkbox.checked;
        });
        
        const button = document.getElementById('next-step-2');
        button.disabled = selectedAudiences.length === 0;
    }

    static async loadScoring() {
        if (!Array.isArray(appState.targetAudiences)) {
            console.error('targetAudiences is not an array in loadScoring');
            return;
        }
        
        const selectedAudiences = appState.targetAudiences.filter((_, index) => {
            const checkbox = document.getElementById(`audience-${index}`);
            return checkbox && checkbox.checked;
        });

        const container = document.getElementById('scoring-container');
        container.innerHTML = `
            <div class="text-center py-8">
                <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
                <p class="text-gray-600">AI оценивает сегменты...</p>
            </div>
        `;

        const forms = [];
        for (const audience of selectedAudiences) {
            try {
                const scores = await DeepSeekAPI.getScoringHints(audience.audience, appState.profession, appState.goal);
                const form = UI.createScoringForm(audience.audience, scores);
                forms.push(form);
            } catch (error) {
                console.error(`Error loading scoring for ${audience.audience}:`, error);
                // Создаем fallback форму с пустыми данными
                const fallbackScores = {
                    pain_score: 5,
                    payment_score: 5,
                    competition_score: 5,
                    pain_reason: 'Ошибка загрузки данных',
                    payment_reason: 'Ошибка загрузки данных',
                    competition_reason: 'Ошибка загрузки данных'
                };
                const form = UI.createScoringForm(audience.audience, fallbackScores);
                forms.push(form);
            }
        }

        // Очищаем контейнер и добавляем все формы
        container.innerHTML = '';
        forms.forEach(form => container.appendChild(form));
        
        // Проверяем завершение скоринга
        setTimeout(() => {
            this.checkStep3Complete();
        }, 100);
    }

    static updateScoring(audience, criterion, value) {
        if (!appState.scoring) {
            appState.scoring = {};
        }
        if (!appState.scoring[audience]) {
            appState.scoring[audience] = {};
        }
        appState.scoring[audience][criterion] = parseInt(value);
        
        this.calculateScore(audience);
        this.checkStep3Complete();
    }

    static calculateScore(audience) {
        if (!appState.scoring) {
            appState.scoring = {};
        }
        const scoring = appState.scoring[audience];
        if (!scoring) return;
        
        const pain = scoring.pain || 0;
        const payment = scoring.payment || 0;
        const competition = scoring.competition || 0;
        
        // Защита от NaN
        if (isNaN(pain) || isNaN(payment) || isNaN(competition)) {
            return;
        }
        
        // Умная формула скоринга
        let score;
        if (scoringFormula === 'smart') {
            // Формула: pain * payment / (competition + 1)
            // Лучше различает перспективные сегменты
            score = (pain * payment) / (competition + 1);
        } else {
            // Взвешенная формула: (pain * w1 + payment * w2) - (competition * w3)
            score = (pain * scoringWeights.pain + payment * scoringWeights.payment) - (competition * scoringWeights.competition);
        }
        

    }

    static checkStep3Complete() {
        if (!Array.isArray(appState.targetAudiences)) {
            console.error('targetAudiences is not an array in checkStep3Complete');
            return;
        }
        
        const selectedAudiences = appState.targetAudiences.filter((_, index) => {
            const checkbox = document.getElementById(`audience-${index}`);
            return checkbox && checkbox.checked;
        });
        
        if (!appState.scoring) {
            appState.scoring = {};
        }
        
        const completedScoring = selectedAudiences.every(audience => {
            const scoring = appState.scoring[audience.audience];
            return scoring && Object.keys(scoring).length === 3;
        });
        
        const button = document.getElementById('next-step-3');
        button.disabled = !completedScoring;
        
        // Если скоринг завершен, показываем уведомление
        if (completedScoring && selectedAudiences.length > 0) {
            NotificationManager.show('AI завершил оценку сегментов!', 'success', 2000);
        }
    }

    static async loadDeepAnalysis() {
        if (!Array.isArray(appState.targetAudiences)) {
            console.error('targetAudiences is not an array in loadDeepAnalysis');
            return;
        }
        
        // Выбираем лучший сегмент по скору
        const selectedAudiences = appState.targetAudiences.filter((_, index) => {
            const checkbox = document.getElementById(`audience-${index}`);
            return checkbox && checkbox.checked;
        });
        
        const scoredAudiences = selectedAudiences
            .map(audience => ({
                ...audience,
                score: this.calculateTotalScore(audience.audience)
            }))
            .sort((a, b) => b.score - a.score)
            .slice(0, 1); // Только 1 лучший сегмент
        
        appState.topSegments = scoredAudiences;
        console.log('Best segment set:', appState.topSegments);

        // Обновляем параметры в панели
        UI.updateCurrentParams(4);

        // Показываем индикатор загрузки
        const loadingElement = document.getElementById('analysis-loading');
        const container = document.getElementById('deep-analysis-container');
        
        if (loadingElement) loadingElement.classList.remove('hidden');
        if (container) container.innerHTML = '';
        
        for (const audience of scoredAudiences) {
            try {
                const analysis = await DeepSeekAPI.getDeepAnalysis(
                    audience.audience, 
                    appState.profession, 
                    appState.goal, 
                    appState.scoring[audience.audience]
                );
                
                // Проверяем, что анализ содержит данные и является объектом
                if (analysis && typeof analysis === 'object' && !Array.isArray(analysis) && Object.keys(analysis).length > 0) {
                    console.log('Creating deep analysis card with data:', analysis);
                    // Сохраняем анализ в appState для экспорта
                    appState.deepAnalysis = analysis;
                    const card = UI.createDeepAnalysisCard(audience.audience, analysis);
                    container.appendChild(card);
                } else {
                    console.error('Invalid analysis data for', audience.audience, ':', analysis);
                    // Используем fallback данные
                    const fallbackAnalysis = {
                        demographics: `${audience.audience}: возраст 25-45 лет, преимущественно женщины, города 100k+`,
                        psychographics: `Ценят качество, ищут решения онлайн, активны в соцсетях`,
                        pain_points: `Нехватка времени, сложность выбора, страх ошибиться`,
                        triggers: `Социальные доказательства, экономия времени, гарантии результата`,
                        channels: `Instagram, TikTok, YouTube, профессиональные форумы`,
                        messaging: `"Экономьте время", "Проверенные решения", "Гарантированный результат"`,
                        isFallback: true
                    };
                    console.log('Using fallback analysis for', audience.audience, ':', fallbackAnalysis);
                    const card = UI.createDeepAnalysisCard(audience.audience, fallbackAnalysis);
                    container.appendChild(card);
                }
            } catch (error) {
                console.error(`Error loading analysis for ${audience.audience}:`, error);
                // Используем fallback данные при ошибке
                const fallbackAnalysis = {
                    demographics: `${audience.audience}: возраст 25-45 лет, преимущественно женщины, города 100k+`,
                    psychographics: `Ценят качество, ищут решения онлайн, активны в соцсетях`,
                    pain_points: `Нехватка времени, сложность выбора, страх ошибиться`,
                    triggers: `Социальные доказательства, экономия времени, гарантии результата`,
                    channels: `Instagram, TikTok, YouTube, профессиональные форумы`,
                    messaging: `"Экономьте время", "Проверенные решения", "Гарантированный результат"`,
                    isFallback: true
                };
                console.log('Using fallback analysis due to error for', audience.audience, ':', fallbackAnalysis);
                const card = UI.createDeepAnalysisCard(audience.audience, fallbackAnalysis);
                container.appendChild(card);
            }
        }
        
        // Скрываем индикатор загрузки
        if (loadingElement) loadingElement.classList.add('hidden');
        
        // Активируем кнопку "Далее" после загрузки анализа
        const nextButton = document.getElementById('next-step-4');
        if (nextButton) {
            nextButton.disabled = false;
        }
        
        // Уведомляем о завершении
        NotificationManager.show('Анализ сегмента завершен!', 'success', 2000);
    }

    static calculateTotalScore(audience) {
        if (!appState.scoring) {
            appState.scoring = {};
        }
        const scoring = appState.scoring[audience];
        if (!scoring) return 0;
        
        const pain = scoring.pain || 0;
        const payment = scoring.payment || 0;
        const competition = scoring.competition || 0;
        
        // Защита от NaN
        if (isNaN(pain) || isNaN(payment) || isNaN(competition)) {
            return 0;
        }
        
        // Умная формула скоринга
        if (scoringFormula === 'smart') {
            // Формула: pain * payment / (competition + 1)
            // Лучше различает перспективные сегменты
            return (pain * payment) / (competition + 1);
        } else {
            // Взвешенная формула: (pain * w1 + payment * w2) - (competition * w3)
            return (pain * scoringWeights.pain + payment * scoringWeights.payment) - (competition * scoringWeights.competition);
        }
    }

    static async loadStrategy() {
        console.log('Loading strategy...', appState.topSegments);
        if (appState.topSegments.length === 0) {
            console.log('No top segments found');
            return;
        }
        
        const bestSegment = appState.topSegments[0].audience;
        console.log('Best segment:', bestSegment);
        
        // Показываем индикатор загрузки
        const loadingElement = document.getElementById('strategy-loading');
        const container = document.getElementById('strategy-container');
        
        if (loadingElement) loadingElement.classList.remove('hidden');
        if (container) container.innerHTML = '';
        
        try {
            console.log('Getting deep analysis for:', bestSegment);
            if (!appState.scoring) {
                appState.scoring = {};
            }
            const analysis = await DeepSeekAPI.getDeepAnalysis(
                bestSegment, 
                appState.profession, 
                appState.goal, 
                appState.scoring[bestSegment]
            );
            console.log('Deep analysis result:', analysis);
            
            console.log('Generating strategy...');
            const strategy = await DeepSeekAPI.generateStrategy(
                bestSegment, 
                appState.profession, 
                appState.goal, 
                analysis
            );
            console.log('Strategy result:', strategy);
            
            appState.strategy = strategy;
            console.log('Final strategy data:', strategy);

            // Обновляем параметры в панели
            UI.updateCurrentParams(5);

            const container = document.getElementById('strategy-container');
            container.innerHTML = '';
            
            // Проверяем, что strategy содержит данные и является объектом (не массивом)
            if (strategy && typeof strategy === 'object' && !Array.isArray(strategy) && Object.keys(strategy).length > 0) {
                console.log('Creating strategy card with data:', strategy);
                const strategyCard = UI.createStrategyCard(strategy);
                container.appendChild(strategyCard);
            } else {
                console.error('Invalid strategy data (empty, not object, or array):', strategy);
                // Принудительно используем fallback данные
                const fallbackStrategy = {
                    target: `${bestSegment}, возраст 25-45 лет, ищет качественные решения`,
                    pain: `Нехватка времени и сложность выбора подходящего специалиста`,
                    solution: `Предоставляем быстрые и проверенные решения с гарантией результата`,
                    channels: `Instagram, TikTok, профессиональные форумы`,
                    messages: `"Экономьте время", "Проверенные решения", "Гарантированный результат"`,
                    content: `1. Кейсы успеха\n2. Советы эксперта\n3. Разбор ошибок\n4. Сравнение подходов\n5. FAQ`,
                    prompt: `Ты ${appState.profession}. ЦА: ${bestSegment}. Создай стратегию продвижения.`,
                    isFallback: true
                };
                console.log('Using forced fallback strategy:', fallbackStrategy);
                const strategyCard = UI.createStrategyCard(fallbackStrategy);
                container.appendChild(strategyCard);
            }
            
            // Добавляем обработчик для кнопки копирования
            const copyBtn = container.querySelector('#copy-prompt-btn');
            if (copyBtn && strategy && strategy.prompt) {
                copyBtn.addEventListener('click', () => {
                    navigator.clipboard.writeText(strategy.prompt);
                    copyBtn.textContent = '✅ Скопировано!';
                    setTimeout(() => {
                        copyBtn.textContent = '📋 Скопировать промт';
                    }, 2000);
                });
            }
        } catch (error) {
            console.error('Error loading strategy:', error);
        } finally {
            // Скрываем индикатор загрузки
            if (loadingElement) loadingElement.classList.add('hidden');
            
            // Уведомляем о завершении
            NotificationManager.show('Стратегия создана!', 'success', 2000);
        }
    }

    static editParams(fromStep) {
        // Показываем модальное окно с текущими параметрами
        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
        modal.id = 'edit-params-modal';
        
        const goalDescriptions = {
            'sell-course': 'Продать онлайн-курс',
            'find-clients': 'Найти клиентов',
            'find-consulting-clients': 'Найти клиентов на личные консультации',
            'brand-awareness': 'Повысить узнаваемость бренда',
            'sell-product': 'Продать физический товар',
            'build-community': 'Построить сообщество',
            'monetize-expertise': 'Монетизировать экспертность',
            'increase-sales': 'Увеличить продажи услуг',
            'expand-business': 'Расширить бизнес',
            'create-content': 'Создать качественный контент'
        };

        const currentGoal = goalDescriptions[appState.goal] || '-';
        const currentProfession = appState.profession || '-';
        const currentSegment = appState.topSegments.length > 0 ? appState.topSegments[0].audience : '-';

        modal.innerHTML = `
            <div class="bg-white rounded-lg p-6 max-w-md w-full mx-4">
                <div class="flex items-center justify-between mb-4">
                    <h3 class="text-lg font-semibold text-gray-900">Текущие параметры</h3>
                    <button id="close-modal" class="text-gray-400 hover:text-gray-600">
                        <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                        </svg>
                    </button>
                </div>
                
                <div class="space-y-4 mb-6">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Профессия</label>
                        <p class="text-sm text-gray-900 bg-gray-50 p-2 rounded">${currentProfession}</p>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Цель</label>
                        <p class="text-sm text-gray-900 bg-gray-50 p-2 rounded">${currentGoal}</p>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Целевая аудитория</label>
                        <p class="text-sm text-gray-900 bg-gray-50 p-2 rounded">${currentSegment}</p>
                    </div>
                </div>
                
                <div class="flex space-x-3">
                    <button id="go-back-to-step1" class="flex-1 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
                        Изменить профессию/цель
                    </button>
                    <button id="go-back-to-step2" class="flex-1 px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors">
                        Изменить ЦА
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Обработчики для модального окна
        document.getElementById('close-modal').addEventListener('click', () => {
            document.body.removeChild(modal);
        });

        document.getElementById('go-back-to-step1').addEventListener('click', () => {
            document.body.removeChild(modal);
            this.goToStep(1);
        });

        document.getElementById('go-back-to-step2').addEventListener('click', () => {
            document.body.removeChild(modal);
            this.goToStep(2);
        });

        // Закрытие по клику вне модального окна
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                document.body.removeChild(modal);
            }
        });
    }

    static restart() {
        // Сбрасываем состояние
        appState.currentStep = 1;
        appState.profession = '';
        appState.goal = '';
        appState.selectedAudiences = [];
        appState.topSegments = [];
        appState.deepAnalysis = null;
        appState.strategy = null;
        appState.scoring = {};

        apiCache = {
            targetAudiences: {},
            scoring: {},
            deepAnalysis: {},
            strategy: {}
        };

        // Очистка полей
        document.getElementById('profession-input').value = '';
        document.getElementById('goal-select').value = '';
        document.getElementById('profession-dropdown').classList.add('hidden');
        clearTimeout(searchTimeout);

        for (let i = 1; i <= 5; i++) {
            const button = document.getElementById(`next-step-${i}`);
            if (button) button.disabled = true;
        }

        // Очищаем localStorage
        DataManager.clearState();
        
        // Показываем первый шаг
        UI.showStep(1);
        
        // Уведомляем пользователя
        NotificationManager.show('Начинаем заново!', 'success', 2000);
    }
}

// Система экспорта результатов
const ExportManager = {
    async exportToPDF() {
        try {
            NotificationManager.show('Генерируем PDF...', 'info');
            
            // Создаем HTML для PDF
            const htmlContent = this.generatePDFHTML();
            
            // Проверяем, есть ли данные для экспорта
            if (!appState.profession || !appState.goal) {
                NotificationManager.show('Нет данных для экспорта. Пройдите все шаги.', 'warning');
                return;
            }
            
            // Проверяем наличие анализа и стратегии
            const currentStep = appState.currentStep;
            if (currentStep < 4) {
                NotificationManager.show('Сначала пройдите анализ целевой аудитории.', 'warning');
                return;
            }
            
            if (currentStep === 4 && !appState.deepAnalysis) {
                NotificationManager.show('Анализ еще не загружен. Подождите немного.', 'warning');
                return;
            }
            
            if (currentStep === 5 && !appState.strategy) {
                NotificationManager.show('Стратегия еще не загружена. Подождите немного.', 'warning');
                return;
            }
            
            // Используем html2pdf.js для генерации PDF
            const element = document.createElement('div');
            element.innerHTML = htmlContent;
            element.style.position = 'absolute';
            element.style.left = '-9999px';
            document.body.appendChild(element);
            
            const opt = {
                margin: 1,
                filename: `ai-strateg-ca-${appState.profession}-${new Date().toISOString().split('T')[0]}.pdf`,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { scale: 2 },
                jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
            };
            
            // Если html2pdf доступен
            if (typeof html2pdf !== 'undefined') {
                await html2pdf().set(opt).from(element).save();
                NotificationManager.show('PDF успешно сохранен!', 'success');
            } else {
                // Fallback - открываем в новом окне для печати
                const newWindow = window.open('', '_blank');
                newWindow.document.write(htmlContent);
                newWindow.document.close();
                newWindow.print();
                NotificationManager.show('Открыто окно для печати', 'info');
            }
            
            document.body.removeChild(element);
        } catch (error) {
            console.error('Export to PDF failed:', error);
            NotificationManager.show('Ошибка при экспорте PDF: ' + error.message, 'error');
        }
    },

    generatePDFHTML() {
        const analysis = appState.deepAnalysis;
        const strategy = appState.strategy;
        const bestSegment = appState.topSegments[0];
        
        console.log('Generating PDF with data:', {
            analysis: analysis,
            strategy: strategy,
            bestSegment: bestSegment,
            profession: appState.profession,
            goal: appState.goal
        });
        
        return `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <title>AI-Стратег: Выбор ЦА</title>
                <style>
                    body { font-family: Arial, sans-serif; margin: 20px; }
                    .header { text-align: center; margin-bottom: 30px; }
                    .section { margin-bottom: 25px; }
                    .section h2 { color: #2563eb; border-bottom: 2px solid #2563eb; padding-bottom: 5px; }
                    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
                    .card { border: 1px solid #e5e7eb; padding: 15px; border-radius: 8px; }
                    .highlight { background-color: #f3f4f6; padding: 10px; border-radius: 5px; }
                </style>
            </head>
            <body>
                <div class="header">
                    <h1>AI-Стратег: Выбор ЦА</h1>
                    <p>Профессия: ${appState.profession}</p>
                    <p>Цель: ${this.getGoalDescription(appState.goal)}</p>
                    <p>Дата: ${new Date().toLocaleDateString('ru-RU')}</p>
                </div>
                
                <div class="section">
                    <h2>Лучший сегмент ЦА</h2>
                    <div class="highlight">
                        <h3>${bestSegment?.audience || 'Не выбран'}</h3>
                        <p>Скоринг: ${bestSegment?.score || 'N/A'}</p>
                    </div>
                </div>
                
                ${analysis ? `
                <div class="section">
                    <h2>Глубокий анализ сегмента</h2>
                    <div class="grid">
                        <div class="card">
                            <h3>👥 Демография</h3>
                            <p>${this.formatFieldForPDF(analysis.demographics)}</p>
                        </div>
                        <div class="card">
                            <h3>🧠 Психография</h3>
                            <p>${this.formatFieldForPDF(analysis.psychographics)}</p>
                        </div>
                        <div class="card">
                            <h3>💔 Боли и проблемы</h3>
                            <p>${this.formatFieldForPDF(analysis.pain_points)}</p>
                        </div>
                        <div class="card">
                            <h3>🎯 Триггеры решений</h3>
                            <p>${this.formatFieldForPDF(analysis.triggers)}</p>
                        </div>
                        <div class="card">
                            <h3>📱 Каналы доступа</h3>
                            <p>${this.formatFieldForPDF(analysis.channels)}</p>
                        </div>
                        <div class="card">
                            <h3>💬 Ключевые сообщения</h3>
                            <p>${this.formatFieldForPDF(analysis.messaging)}</p>
                        </div>
                    </div>
                </div>
                ` : '<div class="section"><h2>Глубокий анализ сегмента</h2><p>Анализ еще не загружен</p></div>'}
                
                ${strategy ? `
                <div class="section">
                    <h2>Маркетинговая стратегия</h2>
                    <div class="card">
                        <h3>🎯 Цель продвижения</h3>
                        <p>${this.formatFieldForPDF(strategy.goal)}</p>
                    </div>
                    <div class="card">
                        <h3>💡 УТП</h3>
                        <p>${this.formatFieldForPDF(strategy.usp)}</p>
                    </div>
                    <div class="card">
                        <h3>📊 Воронка продвижения</h3>
                        <p><strong>Привлечение:</strong> ${this.formatFieldForPDF(strategy.funnel?.attraction)}</p>
                        <p><strong>Прогрев:</strong> ${this.formatFieldForPDF(strategy.funnel?.warming)}</p>
                        <p><strong>Конвертация:</strong> ${this.formatFieldForPDF(strategy.funnel?.conversion)}</p>
                    </div>
                </div>
                ` : '<div class="section"><h2>Маркетинговая стратегия</h2><p>Стратегия еще не загружена</p></div>'}
            </body>
            </html>
        `;
    },

    formatFieldForPDF(field) {
        if (!field) return 'Не указано';
        
        if (typeof field === 'string') {
            return field;
        }
        
        if (Array.isArray(field)) {
            return field.join(', ');
        }
        
        if (typeof field === 'object') {
            const parts = [];
            for (const [key, value] of Object.entries(field)) {
                if (value && typeof value === 'string') {
                    parts.push(`${key}: ${value}`);
                } else if (value && Array.isArray(value)) {
                    parts.push(`${key}: ${value.join(', ')}`);
                }
            }
            return parts.join('; ');
        }
        
        return String(field);
    },

    getGoalDescription(goal) {
        const descriptions = {
            'sell-course': 'Продать онлайн-курс',
            'find-clients': 'Найти клиентов',
            'find-consulting-clients': 'Найти клиентов на личные консультации',
            'brand-awareness': 'Повысить узнаваемость бренда',
            'sell-product': 'Продать физический товар',
            'build-community': 'Построить сообщество',
            'monetize-expertise': 'Монетизировать экспертность',
            'increase-sales': 'Увеличить продажи услуг',
            'expand-business': 'Расширить бизнес',
            'create-content': 'Создать качественный контент'
        };
        return descriptions[goal] || goal;
    },

    exportToJSON() {
        try {
            NotificationManager.show('Подготавливаем данные...', 'info');
            
            const data = {
                timestamp: new Date().toISOString(),
                profession: appState.profession,
                goal: appState.goal,
                selectedAudiences: appState.selectedAudiences,
                topSegments: appState.topSegments,
                deepAnalysis: appState.deepAnalysis,
                strategy: appState.strategy
            };
            
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `ai-strateg-ca-${appState.profession}-${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            NotificationManager.show('JSON файл сохранен!', 'success');
        } catch (error) {
            console.error('Export to JSON failed:', error);
            NotificationManager.show('Ошибка при экспорте JSON', 'error');
        }
    }
};

// Система уведомлений
// Автор: Байлов Илья Олегович (baylov.nsk@gmail.com)
const NotificationManager = {
    show(message, type = 'info', duration = 3000) {
        // Удаляем существующие уведомления
        const existingNotifications = document.querySelectorAll('.notification');
        existingNotifications.forEach(notification => notification.remove());
        
        const notification = document.createElement('div');
        notification.className = `notification fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg transition-all duration-300 transform translate-x-full`;
        
        const colors = {
            success: 'bg-green-500 text-white',
            error: 'bg-red-500 text-white',
            warning: 'bg-yellow-500 text-white',
            info: 'bg-blue-500 text-white'
        };
        
        notification.className += ` ${colors[type] || colors.info}`;
        notification.innerHTML = `
            <div class="flex items-center">
                <span class="mr-2">${this.getIcon(type)}</span>
                <span>${message}</span>
                <button class="ml-4 text-white hover:text-gray-200" onclick="this.parentElement.parentElement.remove()">
                    ✕
                </button>
            </div>
        `;
        
        document.body.appendChild(notification);
        
        // Анимация появления
        setTimeout(() => {
            notification.classList.remove('translate-x-full');
        }, 100);
        
        // Автоматическое удаление
        setTimeout(() => {
            notification.classList.add('translate-x-full');
            setTimeout(() => {
                if (notification.parentElement) {
                    notification.remove();
                }
            }, 300);
        }, duration);
    },
    
    getIcon(type) {
        const icons = {
            success: '✅',
            error: '❌',
            warning: '⚠️',
            info: 'ℹ️'
        };
        return icons[type] || icons.info;
    }
};

// Инициализация приложения
// Автор: Байлов Илья Олегович (baylov.nsk@gmail.com)
document.addEventListener('DOMContentLoaded', () => {
    EventHandlers.init();
    UI.showStep(1);
});
