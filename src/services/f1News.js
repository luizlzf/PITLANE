
import Parser from 'rss-parser';

const parser = new Parser({
    timeout: 15000,
    headers: {
        'User-Agent': 'PITLANE-F1/1.0',
    },
});

const NEWS_FEED =
    'https://motorsport.uol.com.br/rss/f1/news/';

export async function getLatestNews(limit = 10) {
    const response = await fetch(NEWS_FEED, {
        headers: {
            'User-Agent': 'PITLANE-F1/1.0',
            'Accept': 'application/rss+xml, application/xml, text/xml',
        },
        signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
        throw new Error(
            `Erro ao buscar notícias: HTTP ${response.status}`,
        );
    }

    const xml = await response.text();
    const feed = await parser.parseString(xml);

    if (!feed.items?.length) {
        throw new Error('Nenhuma notícia encontrada no feed.');
    }

    return feed.items.slice(0, limit).map((item) => {
        const image =
            item.enclosure?.url
            || item['media:content']?.url
            || item['media:thumbnail']?.url
            || null;

        return {
            title: item.title || 'Notícia sem título',
            description:
                item.contentSnippet
                || item.content
                || 'Acesse a matéria completa para mais informações.',
            url: item.link || null,
            date: item.isoDate || item.pubDate || null,
            image,
            source: 'Motorsport.com Brasil',
        };
    });
}
