# Juice Run

A bilingual group ordering app for people who coordinate drinks through Zalo. One person records the orders, pays the shop and shares individual VietQR reimbursement links. Guests can also join through a browser without creating an account.

Built with Next.js, React, TypeScript and PostgreSQL. The sample configuration is for one gym in Vietnam. It includes two example shops, member discounts, an optional full-price protein scoop, saved orders, manual payment verification and a light or dark installable web app.

## Run locally

Use Node 24, npm and an empty PostgreSQL database. Neon works too. No bot account is required.

```sh
npm ci
cp .env.example .env.local
# Edit DATABASE_URL in .env.local to point to your empty database.
npm run migrate
npm run seed
npm run dev
```

Open http://localhost:3000. Choose a shop and start a run. Try the invitation in a private browser window to join as someone else.

Run the seed once. It prints the group ID and writes the administrator recovery key to a private file named `.owner-secret`. Store it in a password manager and keep it out of deployments. Restore it in Settings to manage the shop directory. Treat group invitations, recovery keys and bill links as private.

## Configure your own deployment

- Use HTTPS and separate preview and production databases. Run migrations with the database owner. Give the server a restricted role with the required application table and sequence permissions. Never expose DATABASE_URL to the client.
- The sample gym and pricing rules are specific to REVL. Review setup-revl.mjs, hi-juice.json, app/domain.ts and the interface before adapting them. Sample shop names do not imply endorsement. Confirm current prices with the shop.
- For the optional Hi! Juice payment panel, provide your own verified image path in NEXT_PUBLIC_SHOP_QR before building. This image is public. It is separate from the organizer's reimbursement account.
- For Zalo, set APP_ORIGIN to your bare HTTPS origin, NEXT_PUBLIC_ZALO_BOT_URL to your bot profile, and server-only ZALO_BOT_TOKEN and ZALO_WEBHOOK_SECRET (at least 32 random characters). Build and deploy first. Run `node --env-file=.env.local setup-zalo.mjs` to check the configuration. Add `--register` to register your own webhook at /api/zalo.
- VietQR image generation sends transfer fields to the QR provider. A payment claim still requires manual verification. Test with consenting participants before handling real orders. Review access, rate limits, backups and data retention before launch.

## Verify

```sh
npm test
npm run build
npm start
```

For integration tests, create a disposable database, migrate and seed it as above, and put its connection string in .env.qa. Run `npm run qa` after building, then `npm run integration` in another terminal. These tests write synthetic records on port 3218. Keep real bot credentials out of the test environment.

## Contributing

Open an issue or pull request with steps to reproduce and test coverage. Keep examples synthetic and report security problems privately to the maintainer.

## License

MIT. See [LICENSE](LICENSE). Third-party services and trademarks remain subject to their own terms.
