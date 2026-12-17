/**
 * Jest setup for the block checkout's own unit tests.
 *
 * Runs on what is already installed for the build (@wordpress/scripts brings jest,
 * jsdom and the babel transform that understands this project's TSX), so the tests
 * add no dependencies. `@woocommerce/*` is WooCommerce's runtime, provided by the
 * store rather than bundled here -- webpack treats it as external, so jest is given
 * the stand-ins under tests/mocks instead.
 */

module.exports = {
	preset: '@wordpress/jest-preset-default',
	rootDir: __dirname,
	testMatch: [ '<rootDir>/tests/**/*.test.[jt]s?(x)' ],
	// The preset's own transform is bare babel-jest, which looks for a babel config
	// file -- and this project has none: the build gets its presets from
	// @wordpress/scripts' webpack config instead. Passing the same preset inline keeps
	// jest able to read this project's TSX without adding a babel config file that
	// would also change the build.
	transform: {
		'\\.[jt]sx?$': [
			require.resolve( 'babel-jest' ),
			{
				babelrc: false,
				configFile: false,
				presets: [ require.resolve( '@wordpress/babel-preset-default' ) ],
			},
		],
	},
	moduleNameMapper: {
		'^@woocommerce/blocks-registry$': '<rootDir>/tests/mocks/woocommerce-blocks-registry.js',
		'^@woocommerce/settings$': '<rootDir>/tests/mocks/woocommerce-settings.js',
	},
};
