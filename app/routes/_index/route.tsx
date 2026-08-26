/**
 * Public landing page — what a merchant sees at the app URL outside the Shopify
 * admin. Anyone arriving with a ?shop parameter is sent straight into the
 * embedded app instead.
 */

import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>PageVault</h1>
        <p className={styles.text}>
          Ready-made pages and sections that match your theme — with the blocks
          that actually convert built in.
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input className={styles.input} type="text" name="shop" />
              <span>e.g: my-shop-domain.myshopify.com</span>
            </label>
            <button className={styles.button} type="submit">
              Log in
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Pages that match your theme</strong>. Every block inherits
            your colours and typography — nothing looks bolted on.
          </li>
          <li>
            <strong>Built for Indian D2C</strong>. COD badges, pincode delivery
            checks, UPI trust marks and WhatsApp CTAs, out of the box.
          </li>
          <li>
            <strong>Your storefront never breaks</strong>. If your plan lapses,
            the layout stays and only the dynamic features pause.
          </li>
        </ul>
      </div>
    </div>
  );
}
