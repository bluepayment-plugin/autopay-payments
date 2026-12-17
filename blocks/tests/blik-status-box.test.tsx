/**
 * The BLIK status box on the BLOCK checkout.
 *
 * The block checkout polls the same endpoint as the classic one
 * (Payment_Status_Controller) and shows the answer in its own React overlay, so the
 * same mistake has to be prevented twice. The classic half of this is covered by
 * tests/js/blik-status-box.test.mjs; this file drives the real
 * AutopayPaymentMethod -- its actual onCheckoutSuccess handler and its actual
 * polling loop -- against a stubbed fetch.
 *
 * The bug behind these tests (AP-192): a poll the shop could not verify was answered
 * with "payment failed", and this overlay rendered it over payments that were going
 * through normally.
 */

import { AutopayPaymentMethod } from '../resources/js/frontend/app';
import { Blik0StatusEnum } from '../resources/js/frontend/enum/Blik0StatusEnum';

const ORDER_RECEIVED_URL = 'https://shop.test/checkout/order-received/4711/?key=wc_order_sTuBkEy123456';

const BLIK_CHANNEL_ID = 509;

type OverlayCall = { message: string; status: string };

/**
 * Boots the payment method with BLIK selected and hands back the handler
 * WooCommerce calls once the order has been placed.
 */
function bootBlikCheckout() {
	const instance: any = new AutopayPaymentMethod();

	const shown: OverlayCall[] = [];
	let hidden = 0;

	instance.blikOverlayRef = {
		current: {
			show: ( message: string, status: string ) => { shown.push( { message, status } ); },
			hide: () => { hidden += 1; },
		},
	};

	instance.state = {
		...instance.state,
		selection: {
			...instance.state.selection,
			selectedChannelId: BLIK_CHANNEL_ID,
			isBlikCodeChannel: true,
		},
	};

	let onCheckoutSuccess: ( () => Promise<any> ) | null = null;

	instance.props = {
		eventRegistration: {
			onPaymentSetup: () => () => undefined,
			onCheckoutSuccess: ( callback: () => Promise<any> ) => {
				onCheckoutSuccess = callback;

				return () => undefined;
			},
		},
		emitResponse: { responseTypes: { SUCCESS: 'success', ERROR: 'error', FAIL: 'failure' } },
	};

	instance.componentDidMount();

	if ( ! onCheckoutSuccess ) {
		throw new Error( 'The payment method did not register an onCheckoutSuccess handler.' );
	}

	return {
		shown,
		hiddenCount: () => hidden,
		placeOrder: onCheckoutSuccess as () => Promise<any>,
	};
}

/** @param bodies One canned admin-ajax reply per expected poll. */
function stubPolls( ...bodies: Array<Record<string, unknown>> ) {
	const requests: FormData[] = [];

	( global as any ).fetch = jest.fn( ( _url: string, options: any ) => {
		requests.push( options.body );

		const body = bodies[ Math.min( requests.length - 1, bodies.length - 1 ) ];

		return Promise.resolve( { ok: true, json: () => Promise.resolve( body ) } );
	} );

	return requests;
}

/**
 * Runs the handler to completion. The overlay is deliberately held for 3 seconds
 * before the checkout is allowed to continue, and each retry waits another 3.
 */
async function settle( run: () => Promise<any> ) {
	const pending = run();

	await jest.advanceTimersByTimeAsync( 30000 );

	return pending;
}

beforeEach( () => {
	jest.useFakeTimers();
} );

afterEach( () => {
	jest.useRealTimers();
	jest.restoreAllMocks();
	delete ( global as any ).fetch;
} );

describe( 'Block checkout BLIK status box', () => {

	it( 'sends both proofs of ownership with every poll', async () => {
		const requests = stubPolls( { status: Blik0StatusEnum.STATUS_SUCCESS, message: 'Payment successful.' } );
		const checkout = bootBlikCheckout();

		await settle( checkout.placeOrder );

		expect( requests ).toHaveLength( 1 );
		expect( requests[ 0 ].get( 'action' ) ).toBe( 'bm_payment_get_status_action' );
		expect( requests[ 0 ].get( 'nonce' ) ).toBe( 'nonce-minted-while-the-shopper-was-a-guest' );
		expect( requests[ 0 ].get( 'status_token' ) ).toBe( 'session-token-minted-at-render' );
	} );

	it( 'announces a confirmed payment', async () => {
		stubPolls( { status: Blik0StatusEnum.STATUS_SUCCESS, message: 'Payment successful.', order_received_url: ORDER_RECEIVED_URL } );
		const checkout = bootBlikCheckout();

		const result = await settle( checkout.placeOrder );

		expect( checkout.shown ).toContainEqual( { message: 'Payment successful.', status: Blik0StatusEnum.STATUS_SUCCESS } );
		expect( result.type ).toBe( 'success' );
	} );

	it( 'keeps polling while the payment is still being confirmed', async () => {
		const requests = stubPolls(
			{ status: Blik0StatusEnum.STATUS_CHECK_DEVICE, message: 'Check your device.' },
			{ status: Blik0StatusEnum.STATUS_SUCCESS, message: 'Payment successful.' }
		);
		const checkout = bootBlikCheckout();

		await settle( checkout.placeOrder );

		expect( requests.length ).toBeGreaterThan( 1 );
		expect( checkout.shown[ 0 ] ).toEqual( { message: 'Check your device.', status: Blik0StatusEnum.STATUS_CHECK_DEVICE } );
	} );

	it( 'shows a failure only for a payment Autopay actually declined', async () => {
		stubPolls( { status: Blik0StatusEnum.STATUS_ERROR, message: 'Payment failed.', order_received_url: ORDER_RECEIVED_URL } );
		const checkout = bootBlikCheckout();

		await settle( checkout.placeOrder );

		expect( checkout.shown ).toContainEqual( { message: 'Payment failed.', status: Blik0StatusEnum.STATUS_ERROR } );
	} );

	/*
	 * -------------------------------------------------------------------------
	 * AP-192 -- the ways of NOT knowing, none of which may read as a failure.
	 * -------------------------------------------------------------------------
	 */

	it( 'never calls an unverifiable poll a failed payment', async () => {
		const requests = stubPolls( {
			status: Blik0StatusEnum.STATUS_UNKNOWN,
			message: 'Waiting for transaction confirmation.',
			order_received_url: ORDER_RECEIVED_URL,
		} );
		const checkout = bootBlikCheckout();

		const result = await settle( checkout.placeOrder );

		expect( checkout.shown ).toEqual( [
			{ message: 'Waiting for transaction confirmation.', status: Blik0StatusEnum.STATUS_UNKNOWN },
		] );
		expect( checkout.shown.every( ( call ) => call.status !== Blik0StatusEnum.STATUS_ERROR ) ).toBe( true );
		expect( checkout.shown.every( ( call ) => ! call.message.toLowerCase().includes( 'failed' ) ) ).toBe( true );

		// Not retried: the nonce will not start verifying again by itself, and the
		// order-received page reports the real status anyway.
		expect( requests ).toHaveLength( 1 );

		// The checkout still succeeds, so WooCommerce takes the shopper to that page.
		expect( result.type ).toBe( 'success' );
	} );

	it( 'does not turn a transport failure into a failed payment', async () => {
		( global as any ).fetch = jest.fn( () => Promise.resolve( { ok: false, json: () => Promise.resolve( {} ) } ) );
		const checkout = bootBlikCheckout();

		const result = await settle( checkout.placeOrder );

		expect( checkout.shown ).toEqual( [
			{ message: 'Waiting for transaction confirmation.', status: Blik0StatusEnum.STATUS_UNKNOWN },
		] );
		expect( result.type ).toBe( 'success' );
	} );

	it( 'does not turn an unreadable reply into a failed payment', async () => {
		( global as any ).fetch = jest.fn( () => Promise.resolve( {
			ok: true,
			json: () => Promise.reject( new SyntaxError( 'Unexpected token < in JSON' ) ),
		} ) );
		const checkout = bootBlikCheckout();

		await settle( checkout.placeOrder );

		expect( checkout.shown ).toEqual( [
			{ message: 'Waiting for transaction confirmation.', status: Blik0StatusEnum.STATUS_UNKNOWN },
		] );
	} );

	it( 'treats a status it has never heard of as terminal rather than failed', async () => {
		const requests = stubPolls( { status: 'something_added_later', message: 'anything', order_received_url: ORDER_RECEIVED_URL } );
		const checkout = bootBlikCheckout();

		await settle( checkout.placeOrder );

		expect( requests ).toHaveLength( 1 );
		expect( checkout.shown.every( ( call ) => call.status !== Blik0StatusEnum.STATUS_ERROR ) ).toBe( true );
	} );
} );
