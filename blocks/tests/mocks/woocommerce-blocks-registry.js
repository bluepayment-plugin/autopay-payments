/**
 * Stand-in for WooCommerce Blocks' payment-method registry.
 *
 * app.tsx registers itself at import time; the tests only need that call to succeed,
 * but the captured config is kept so a test can assert on it.
 */

const registered = [];

module.exports = {
	registerPaymentMethod: ( config ) => {
		registered.push( config );

		return config;
	},
	__registered: registered,
};
