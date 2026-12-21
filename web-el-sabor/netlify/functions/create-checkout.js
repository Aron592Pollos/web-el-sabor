exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'Método no permitido' })
        };
    }

    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
        return {
            statusCode: 500,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'Falta la variable STRIPE_SECRET_KEY en Netlify' })
        };
    }

    try {
        const { items, customerName, customerPhone, pickupTime, orderNumber } = JSON.parse(event.body);

        if (!items || !items.length) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ error: 'El carrito está vacío' })
            };
        }

        const origin = event.headers.origin || 'https://asadero-el-sabor-murcia.netlify.app';

        // Construir parámetros en formato x-www-form-urlencoded para la API de Stripe (sin librerías externas)
        const params = new URLSearchParams();
        params.append('mode', 'payment');
        params.append('payment_method_types[0]', 'card');
        params.append('success_url', `${origin}/?pago=ok&pedido=${encodeURIComponent(orderNumber || '')}`);
        params.append('cancel_url', `${origin}/?pago=cancelado`);
        params.append('metadata[orderNumber]', orderNumber || '');
        params.append('metadata[customerName]', customerName || '');
        params.append('metadata[customerPhone]', customerPhone || '');
        params.append('metadata[pickupTime]', pickupTime || '');

        items.forEach((item, index) => {
            params.append(`line_items[${index}][price_data][currency]`, 'eur');
            params.append(`line_items[${index}][price_data][product_data][name]`, item.name);
            params.append(`line_items[${index}][price_data][product_data][description]`, `Recogida: ${pickupTime} h · Pedido ${orderNumber}`);
            params.append(`line_items[${index}][price_data][unit_amount]`, String(Math.round(Number(item.price) * 100)));
            params.append(`line_items[${index}][quantity]`, String(Number(item.qty) || 1));
        });

        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${secretKey}`,
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: params.toString()
        });

        const session = await stripeRes.json();

        if (!stripeRes.ok || !session.url) {
            throw new Error(session.error?.message || 'Error al crear la sesión en Stripe');
        }

        return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: session.url, sessionId: session.id })
        };
    } catch (err) {
        console.error('Error creando sesión de Stripe:', err);
        return {
            statusCode: 500,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: err.message })
        };
    }
};
