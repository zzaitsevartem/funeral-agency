import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs, ProductListing } from "@/components/storefront";
import { getCategories, getProduct, getProducts } from "@/lib/catalog";
import { categoryByPath } from "@/lib/catalog-shared";
import { ProductDetail } from "@/components/product-detail";

export const dynamic = "force-dynamic";

const legacyVersacePath = "/catalog/groby_derevyannye/groby_lakirovannye/seriya_italiya_1/grob_versache_/";

function LegacyVersaceDetail() {
  return <div className="product-detail-page legacy-product-page">
    <header className="product-detail-title-band"><div className="product-detail-title-inner">
      <Breadcrumbs items={[{ name: "Каталог", href: "/catalog/" }, { name: "Серия Италия 1", href: "/catalog/groby_derevyannye/groby_lakirovannye/seriya_italiya_1/" }, { name: "Премиальный гроб Версаче" }]} />
      <h1>Премиальный гроб Версаче</h1>
    </div></header>
    <div className="product-detail-layout legacy-product-layout">
      <section className="product-description" aria-label="Описание товара">
        <div className="product-description-copy"><h2>Описание</h2><p>Калиброванный массив сосны — на дереве нет сучков и обзолов.</p><p>Внутри — атласная постель с выворотом и подушка.</p><p>Доступен к заказу прямо сейчас.</p></div>
        <div className="legacy-product-note"><strong>Уточнить доступность и условия заказа</strong><p>Свяжитесь с консультантом «Фаворит», чтобы подтвердить комплектацию и доставку.</p><Link className="v-btn green" href="/contacts/">Связаться с нами</Link></div>
      </section>
      <div className="product-gallery" aria-label="Фотография товара"><div className="product-gallery-stage"><img src="/upload/resize_cache/statikfile/362/bfd/300_200_1/enyrxd6zuwb25ff86jy5101kf6jh4yye.webp" alt="Премиальный гроб Версаче" /></div></div>
      <aside className="product-purchase"><section className="product-delivery-card"><h2>Серия Италия</h2><p>Премиальная модель из каталога ритуальных товаров.</p><Link href="/catalog/groby_derevyannye/groby_lakirovannye/seriya_italiya_1/">Все товары серии</Link></section></aside>
    </div>
  </div>;
}

type Props = { params: Promise<{ segments: string[] }>; searchParams: Promise<Record<string,string | string[] | undefined>> };

export default async function CatalogRoute({ params, searchParams }: Props) {
  const [{ segments }, query, categories] = await Promise.all([params, searchParams, getCategories()]);
  const path = `/catalog/${segments.join("/")}/`;
  const product = await getProduct(path);
  if (product) {
    const category = categories.find(item => item.id === product.categoryId);
    const related = category ? await getProducts({ category: category.path, limit: 12 }) : undefined;
    return <ProductDetail product={product} categories={categories} relatedProducts={related?.items.filter(item => item.id !== product.id)} />;
  }

  if (path === legacyVersacePath) return <LegacyVersaceDetail />;

  const current = categoryByPath(categories, path);
  if (!current) notFound();
  const value = (name: string) => { const param = query[name]; return Array.isArray(param) ? param[0] : param; };
  const page = Number(value("page") || "1");
  const attributes=Object.fromEntries(Object.entries(query).filter(([key])=>key.startsWith("attributes[" )).map(([key,param])=>[key,Array.isArray(param)?param[0]:param]));
  const listing = await getProducts({ category: current.path, sort: value("sort"), page: Number.isFinite(page) ? page : 1, limit: 24, minPrice: value("minPrice"), maxPrice: value("maxPrice"), facets: 1, ...attributes });
  return <ProductListing categories={categories} current={current} products={listing.items} total={listing.total} facets={listing.facets} initialPage={listing.page} />;
}
