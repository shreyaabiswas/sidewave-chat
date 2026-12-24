# Sidewave

Sidewave pairs two visitors for a live text conversation without accounts. Pick a few interests, find a stranger, or roll an icebreaker to get the chat going. Browsers encrypt message contents before the server relays them, and the app does not save transcripts.

Each matchmaking attempt creates a fresh, temporary key pair. The anonymous matching server introduces public keys, so users must compare the full security code through a separate trusted channel to detect key substitution. This comparison does not identify the other person. A compromised server can also deliver modified app code; the operator must protect the deployment. The server can see connection information, interests, message timing and size, and typing activity. Only message contents are end-to-end encrypted. Deployment replaces the old plaintext protocol, and active chats will disconnect.

## Run locally

Use Node.js 24 LTS.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Use two tabs to try matchmaking. Use HTTPS outside localhost so the RootCap worker can run its spam check.

## Deploy to Railway

1. Publish these files to the branch you want Railway to deploy. In [Railway’s New Project screen](https://railway.com/new), choose **GitHub Repo** and select that repository and branch. Railway builds the included Dockerfile and checks `/health`.
2. Under **Networking → Public Networking**, generate a domain. Railway supplies `PORT` and terminates HTTPS. Keep the service at **one replica**: matchmaking, replay protection, and rate limits are stored in memory. Restarting disconnects active chats.
3. Visit the HTTPS domain in two tabs and confirm that both can join, exchange a message, and leave.

The server generates its own random RootCap signing secret at startup. You can set `ROOTCAP_SECRET` to a random value of at least 32 characters if you want a fixed secret. Keep it in Railway Variable.

Set `PUBLIC_ORIGIN` to the exact public HTTPS origin to limit browser requests to a single domain and enable canonical links and `/sitemap.xml` for search engines.

For a reverse proxy outside Railway, set `TRUST_PROXY_HOPS` only when the proxy path has a fixed, trusted hop count.

### Enable one-click installs

Create a [Railway template](https://docs.railway.com/templates/create) from the service in your workspace. Keep one replica and configure a generated public domain in the template. Use Railway’s generated URL in the [Deploy on Railway button](https://docs.railway.com/templates/publish-and-share#deploy-on-railway-button) after verifying a fresh deployment. The deploy button depends on the template URL that Railway assigns to your workspace.
