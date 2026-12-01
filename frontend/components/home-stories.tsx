"use client";

import { useEffect, useState } from "react";
import styles from "./home-stories.module.css";

type Slide = { image: string; title: string; body?: string[]; bullets?: string[]; action?: string };
type Story = { title: string; image: string; slides: Slide[] };

const stories: Story[] = [
  {
    title: "Как организовать похороны самостоятельно",
    image: "/stories/01-avatar-organize.png",
    slides: ["Определиться со способом погребения (захоронение / кремация)", "Приобрести ритуальные товары (гроб, венки, транспорт)", "Оформить необходимые документы в МФЦ", "Закажите копку могилы или процесс кремации", "Организуйте поминальную трапезу"].map(title => ({
      image: "/stories/02-slide-organize.png", title,
    })),
  },
  {
    title: "Необходимый комплект товаров для похорон",
    image: "/stories/03-avatar-kit.png",
    slides: [
      { title: "Специализированный транспорт", image: "/stories/04-slide-kit-transport.png", action: "готовые комплекты для похорон" },
      { title: "Крест или табличка", image: "/stories/05-slide-kit-cross.png" },
      { title: "Венок или кремационная композиция", image: "/stories/04-slide-kit-transport.png" },
      { title: "Текстиль (покрывало / подушка)", image: "/stories/06-slide-kit-textile.png" },
      { title: "Гроб (с внутренним наполнением)", image: "/stories/07-slide-kit-coffin.png" },
      { title: "Одежда для усопшего", image: "/stories/04-slide-kit-transport.png" },
    ],
  },
  {
    title: "Остерегайтесь мошенников",
    image: "/stories/08-avatar-warning.jpeg",
    slides: [{
      title: "Остерегайтесь мошенников", image: "/stories/09-slide-warning.jpeg",
      body: ["Если к вам в дом пришел ритуальный агент, которого вы не вызывали, то скорее всего информация о вашем горе была получена незаконным путем и затраты на приобретение данной информации может быть заложена в итоговую стоимость организации похорон от этого агента.", "Будьте бдительны!"],
    }],
  },
  {
    title: "Пособия от государства",
    image: "/stories/10-avatar-benefit.webp",
    slides: [{
      title: "Пособия от государства", image: "/stories/11-slide-benefit.webp",
      body: ["С начала февраля 2025 года базовая сумма социального пособия равна 9 165,37 руб. Эта сумма может быть увеличена за счет региональных добавок.", "Пособие с региональными надбавками в Москве:"],
      bullets: ["Неработавшие пенсионеры — 24 551 руб.", "Неработавшие граждане — 24 551 руб.", "Участники ВОВ — до 49 086 руб.", "Ветераны боевых действий — до 66 000 руб.", "Ветераны военной службы — до 66 000 руб.", "Действующие военнослужащие — до 66 000 руб.", "Контрактные военнослужащие — до 66 000 руб."],
    }],
  },
  {
    title: "Перевозка усопшего в другой город",
    image: "/stories/12-avatar-transport.png",
    slides: [{
      title: "Перевозка усопшего в другой город", image: "/stories/13-slide-transport.png",
      body: ["Перевозка может осуществляться тремя видами:", "Если для перевозки тела используется самолет или поезд — необходим цинковый ящик, в который грузят гроб с телом. Если для перевозки используется автомобиль, то ничего кроме гроба не требуется."],
      bullets: ["автомобилем", "поездом", "самолетом"],
    }],
  },
];

export function HomeStories() {
  const [activeStory, setActiveStory] = useState(-1);
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const currentStory = stories[activeStory];

  const close = () => setActiveStory(-1);
  const advance = (direction: number) => {
    if (!currentStory) return;
    const next = activeSlide + direction;
    if (next >= 0 && next < currentStory.slides.length) setActiveSlide(next);
    else if (direction > 0) close();
    else if (activeStory > 0) {
      setActiveStory(activeStory - 1);
      setActiveSlide(stories[activeStory - 1].slides.length - 1);
    } else close();
  };

  useEffect(() => {
    if (!currentStory) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight" || event.key === " ") advance(1);
      if (event.key === "ArrowLeft") advance(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!currentStory) return;
    if (paused) return;
    const timer = window.setTimeout(() => advance(1), 5000);
    return () => window.clearTimeout(timer);
  }, [activeStory, activeSlide, paused]);

  return <>
    <div className={`${styles.list} v-container`} aria-label="Полезная информация">
      {stories.map((story, index) => <button className={styles.story} key={story.title} onClick={() => { setActiveStory(index); setActiveSlide(0); }} aria-label={`Открыть историю: ${story.title}`}>
        <span className={styles.cover}><img src={story.image} alt="" /></span><span>{story.title}</span>
      </button>)}
    </div>
    {currentStory && <div className={styles.backdrop} role="presentation" onClick={close}>
      <section className={styles.viewer} role="dialog" aria-modal="true" aria-label={currentStory.title} onClick={event => event.stopPropagation()}>
        <div className={styles.progress} aria-hidden="true">{currentStory.slides.map((slide, index) => <span key={`${slide.title}-${index}`} className={index < activeSlide ? styles.seen : index === activeSlide ? styles.active : ""}><i /></span>)}</div>
        <button className={styles.close} onClick={close} aria-label="Закрыть историю">×</button>
        <img className={styles.media} src={currentStory.slides[activeSlide].image} alt="" />
        <div className={styles.copy} key={`${activeStory}-${activeSlide}`}>
          <h2>{currentStory.slides[activeSlide].title}</h2>
          {currentStory.slides[activeSlide].body?.map(text => <p key={text}>{text}</p>)}
          {currentStory.slides[activeSlide].bullets && <ul>{currentStory.slides[activeSlide].bullets!.map(text => <li key={text}>{text}</li>)}</ul>}
          {currentStory.slides[activeSlide].action && <p><a href="/#v-service-block" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>{currentStory.slides[activeSlide].action}</a></p>}
        </div>
        <button className={`${styles.turn} ${styles.previous}`} onClick={() => advance(-1)} aria-label="Предыдущий кадр" />
        <button className={`${styles.turn} ${styles.next}`} onClick={() => advance(1)} aria-label="Следующий кадр" />
      </section>
    </div>}
  </>;
}
