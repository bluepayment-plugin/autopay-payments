/**
 * Stand-in for the server-rendered payment-method data.
 *
 * Keys are spelled exactly as WC_Gateway_Autopay_Blocks_Support::get_payment_method_data()
 * sends them, so a rename on the PHP side that forgets this surface shows up as a
 * failing test rather than as an undefined at checkout.
 */

const PAYMENT_METHOD_DATA = {
	title: 'Autopay',
	description: '',
	icon_src: 'https://shop.test/logo.svg',
	whitelabel: true,
	offer_google_pay_on_checkout: false,
	gpay_data: [],
	gpay_type: 'with_redirect',
	supports: [],
	place_order_button_label: 'Pay with Autopay',
	channels: [],
	recurring_blocked: false,
	recurring_blocked_message: '',
	messages: {
		payment_failed: 'Payment failed',
		payment_status_unknown: 'Waiting for transaction confirmation.',
		no_payment_channel_selected: 'No payment channel selected.',
	},
	adminAjaxUrl: 'https://shop.test/wp-admin/admin-ajax.php',
	nonce: 'nonce-minted-while-the-shopper-was-a-guest',
	status_token: 'session-token-minted-at-render',
	environment: 'sandbox',
	shopBaseCountryCode: 'PL',
	card_widget_config: null,
	brand_badges: [],
	brand_summary_text: '',
};

module.exports = {
	getPaymentMethodData: () => PAYMENT_METHOD_DATA,
	__PAYMENT_METHOD_DATA: PAYMENT_METHOD_DATA,
};
